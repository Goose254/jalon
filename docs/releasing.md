# Releasing Jalon

How a maintainer cuts a release, what the workflow does, how to check a published release by hand, and what to do when the run fails halfway. The contract (names, assets, `release.json`, signing identity) is what `install.sh` and `jalon` rely on: do not change it without changing them.

## Cut a release

1. Pick the version `X.Y.Z` (plain semantic version, no suffix).
2. Set `"version": "X.Y.Z"` in the five `package.json` files: the root, `apps/api`, `apps/web`, `packages/shared` and `packages/editor`.
3. Check `deploy/min-upgrade-from`. It holds the oldest version that can update straight to this release. Raise it only when the new release cannot be reached from older ones (for example a migration that needs an intermediate version). It is copied into `release.json` as `minUpgradeFrom`.
4. In `CHANGELOG.md`, rename the `Unreleased` section to `[X.Y.Z] - YYYY-MM-DD`, add a fresh empty `Unreleased` section above it, and fix the comparison links if you keep any.
5. Run `make qa E2E=1`, commit the version bump and the changelog on `master`, push `master` and wait for its CI run to pass. The CI builds both production images and starts the production stack on every push, so a Dockerfile or stack failure shows here, before a tag exists.
6. Tag that commit and push the tag:

   ```bash
   git tag vX.Y.Z
   git push origin vX.Y.Z
   ```

The tag must be `v` followed by the version in `package.json`, and it must be on `master`. The workflow refuses anything else before building.

Never move or reuse a tag. A signature binds the image digests to the exact tag that produced them.

## What the workflow does

`.github/workflows/release.yml` runs on every `v*` tag.

1. **check**: the tag equals `v` plus the version of the five `package.json` files, `deploy/min-upgrade-from` exists, the commit is on `master`.
2. **gates**: the whole of `ci.yml`: lint, unit, API, build, browser tests, the script checks (ShellCheck on `install.sh`, `deploy/jalon`, `deploy/lib/*.sh` and the other scripts; actionlint on the workflows; a check that every action is pinned by commit; `docker compose config` on the stack files), a build of both production images, and the production stack installed with `install.sh --from-source` and asked for its health, its proxy, its doctor and its monitoring endpoint.
3. **images**: builds `jalon-api` and `jalon-web` for `linux/amd64` and `linux/arm64` and pushes them to `ghcr.io/goose254/` tagged with the version. No build cache is used.
4. **sign**: signs each image digest with cosign (keyless, through the workflow identity), checks the signature, generates a software bill of materials (SPDX) per image, and attaches build provenance and the bill of materials to the image as attestations.
5. **bundle**: writes `release.json` (version, `minUpgradeFrom`, date, the two image digests), builds `jalon-<version>.tar.gz` with `bin/release/build-bundle`, signs it and `install.sh` with `cosign sign-blob --bundle`, checks both signatures, and attests their provenance.
6. **upgrade**: installs the previous release with its own published installer, creates an invitation, runs `jalon update` to the candidate, then checks health and that the invitation survived. It is skipped, with a log line saying why, when no previous release exists, when the previous release is older than `minUpgradeFrom`, when it has no `jalon update` command, or when the repository variable `JALON_UPGRADE_JOB_ENABLED` is not `true`.
7. **release**: creates the GitHub release with generated notes and exactly four assets: `jalon-<version>.tar.gz`, `jalon-<version>.tar.gz.sigstore.json`, `install.sh`, `install.sh.sigstore.json`.

No secret is used besides the automatic `GITHUB_TOKEN`, and no signing key exists: signatures come from the short-lived identity GitHub issues to the workflow run. The software bills of materials are also kept as the `sbom` artifact of the run.

You can build the bundle locally from any `release.json`:

```bash
bin/release/build-bundle release.json out/
```

It prints the archive path and its SHA-256. The same inputs give the same bytes.

## How `install.sh` consumes a release

The installer published with a release (`install.sh` and its `.sigstore.json`) does, without `--from-source`:

1. reads the latest version from the redirect of `https://github.com/Goose254/jalon/releases/latest` (or takes `--version`);
2. downloads `jalon-<version>.tar.gz` and its signature, and verifies it with `cosign verify-blob` against the identity `https://github.com/Goose254/jalon/.github/workflows/release.yml@refs/tags/v<version>` and the GitHub issuer. It stops before changing anything when cosign is missing or the signature does not verify;
3. unpacks it, checks that `release.json` names the same version and two image references of the form `ghcr.io/goose254/jalon-api@sha256:<digest>` and `ghcr.io/goose254/jalon-web@sha256:<digest>`;
4. runs `cosign verify` on each digest with the same identity, and only then `docker pull`s it;
5. writes `.env` with the digests as `JALON_API_IMAGE` and `JALON_WEB_IMAGE`, installs the stack files and the `lib/` directory, applies the migrations and starts the stack.

The names in the workflow (`IMAGE_API`, `IMAGE_WEB`, the signing identity) and the names in `install.sh` and `deploy/lib/release.sh` (`IMAGE_REGISTRY`, `RELEASE_IDENTITY`) must stay equal. They were compared when this was written.

## Test the result before announcing

A release cannot be dry-run with a suffixed tag (`v0.1.0-rc.1` is refused by the `check` job: a version is a plain `X.Y.Z`), so the first tag is the real one. Before you tell anybody, on a clean machine that has Docker and cosign and no checkout of the repository:

1. Check the signatures by hand (the next section).
2. Install the way a user does: download `install.sh` and its signature from the release, verify it with `cosign verify-blob`, then `bash install.sh --version X.Y.Z --host <a throwaway host name or localhost> --admin-email <you> --yes --dir <a throwaway directory> --project-name jalon-release-check --http-port 8480 --https-port 8443`.
3. In that directory: `./jalon doctor` (no failure), `./jalon backup`, `./jalon backup verify <backup>`, `./jalon restore <backup> --to-scratch`, `./jalon monitoring-url` and the `curl` line it prints.
4. Open the invitation link the installer printed and sign in.
5. Remove it: `docker compose --project-directory <directory> -f <directory>/compose.yaml down --volumes`, then delete the directory.

The update path (`jalon update`) cannot be tested with a single release. When the second release exists, set `JALON_UPGRADE_JOB_ENABLED` (below) so the workflow tests the update from the first.

## Check a published release by hand

You need [cosign](https://docs.sigstore.dev/cosign/system_config/installation/) and, for attestations, the GitHub CLI. Replace `X.Y.Z`.

```bash
version=X.Y.Z
identity="https://github.com/Goose254/jalon/.github/workflows/release.yml@refs/tags/v$version"
issuer=https://token.actions.githubusercontent.com
base="https://github.com/Goose254/jalon/releases/download/v$version"

curl -fsSLO "$base/jalon-$version.tar.gz"
curl -fsSLO "$base/jalon-$version.tar.gz.sigstore.json"
cosign verify-blob --bundle "jalon-$version.tar.gz.sigstore.json" \
  --certificate-identity "$identity" --certificate-oidc-issuer "$issuer" "jalon-$version.tar.gz"

curl -fsSLO "$base/install.sh"
curl -fsSLO "$base/install.sh.sigstore.json"
cosign verify-blob --bundle install.sh.sigstore.json \
  --certificate-identity "$identity" --certificate-oidc-issuer "$issuer" install.sh
```

The images are named by digest in `release.json`, inside the archive:

```bash
tar -xzOf "jalon-$version.tar.gz" release.json
cosign verify --certificate-identity "$identity" --certificate-oidc-issuer "$issuer" \
  ghcr.io/goose254/jalon-api@sha256:<digest>
cosign verify --certificate-identity "$identity" --certificate-oidc-issuer "$issuer" \
  ghcr.io/goose254/jalon-web@sha256:<digest>
```

Build provenance and the bills of materials:

```bash
gh attestation verify "jalon-$version.tar.gz" --repo Goose254/jalon
gh attestation verify oci://ghcr.io/goose254/jalon-api@sha256:<digest> --repo Goose254/jalon
gh attestation verify oci://ghcr.io/goose254/jalon-api@sha256:<digest> --repo Goose254/jalon \
  --predicate-type https://spdx.dev/Document/v2.3
```

## First release only

- The images are created private. After the first push, open each package (`jalon-api`, `jalon-web`) under the repository owner's packages, confirm it is linked to the repository, and set its visibility to public. Until then, installs cannot pull them.
- The release workflow uses the repository variable `JALON_UPGRADE_JOB_ENABLED` (Settings, Secrets and variables, Actions, Variables). Leave it unset for the first release, which has no previous release to update from. Set it to `true` once a release exists: the job then installs the previous release, updates it to the candidate with `jalon update --bundle`, and checks health and data.
- The `check` job refuses any repository other than `Goose254/jalon` and any tag that is not `v` plus a plain `X.Y.Z`. A fork that wants to release changes the repository name there, in `install.sh` and in `deploy/lib/release.sh`.
- Attestations (`actions/attest-*`) need the repository to be public, or a plan that supports them for private repositories.
- The signatures are made by the cosign that `sigstore/cosign-installer` installs in the workflow, and checked by the cosign of the person who installs. Keep both on the same major version: an older cosign may not read a signature made by a newer one.

## When the run fails halfway

Read the failed job first. Then, by what already happened:

- **Before `images` pushed anything** (check, gates): fix the cause, then either re-run the failed jobs or, if a file had to change, delete the tag, commit the fix, and tag again. Nothing was published, so deleting the tag is safe.
- **`images` pushed, a later job failed** (sign, bundle, upgrade): use "Re-run failed jobs" on the run. The jobs that succeeded keep their outputs, so the digests stay the same. Do not re-run the whole workflow: it rebuilds the images under the same tag and the earlier signatures would no longer match the tag.
- **The upgrade job failed**: this is a real finding. Do not publish. Fix the cause, then publish the fix as the next patch version (`X.Y.Z+1`): images already pushed under the failed version must not be released.
- **`release` failed after creating the release or part of its assets**: delete the release (`gh release delete vX.Y.Z`, keep the tag) and re-run the failed job. A release must hold the four assets or none.
- **A published release is wrong**: do not edit or replace its assets and do not move the tag. Delete the release if nobody installed it yet, otherwise publish a fixed patch version and say so in its notes.
