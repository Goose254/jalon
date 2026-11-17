# Releasing Jalon

How a maintainer cuts a release, what the workflow does, how to check a published release by hand, and what to do when the run fails halfway. The contract (names, assets, `release.json`, signing identity) is what `install.sh` and `jalon` rely on: do not change it without changing them.

## Cut a release

1. Pick the version `X.Y.Z` (plain semantic version, no suffix).
2. Set `"version": "X.Y.Z"` in the five `package.json` files: the root, `apps/api`, `apps/web`, `packages/shared` and `packages/editor`.
3. Check `deploy/min-upgrade-from`. It holds the oldest version that can update straight to this release. Raise it only when the new release cannot be reached from older ones (for example a migration that needs an intermediate version). It is copied into `release.json` as `minUpgradeFrom`.
4. Run `make qa E2E=1` and commit the version bump on `master`.
5. Tag that commit and push the tag:

   ```bash
   git tag vX.Y.Z
   git push origin vX.Y.Z
   ```

The tag must be `v` followed by the version in `package.json`, and it must be on `master`. The workflow refuses anything else before building.

Never move or reuse a tag. A signature binds the image digests to the exact tag that produced them.

## What the workflow does

`.github/workflows/release.yml` runs on every `v*` tag.

1. **check**: the tag equals `v` plus the version of the five `package.json` files, `deploy/min-upgrade-from` exists, the commit is on `master`.
2. **gates**: the whole of `ci.yml` (lint, unit, API, build, browser and script checks).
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
- The release workflow uses the repository variable `JALON_UPGRADE_JOB_ENABLED` (Settings, Secrets and variables, Actions, Variables). Leave it unset until `jalon update` can target a bundle that is not published yet; then set it to `true`.

## When the run fails halfway

Read the failed job first. Then, by what already happened:

- **Before `images` pushed anything** (check, gates): fix the cause, then either re-run the failed jobs or, if a file had to change, delete the tag, commit the fix, and tag again. Nothing was published, so deleting the tag is safe.
- **`images` pushed, a later job failed** (sign, bundle, upgrade): use "Re-run failed jobs" on the run. The jobs that succeeded keep their outputs, so the digests stay the same. Do not re-run the whole workflow: it rebuilds the images under the same tag and the earlier signatures would no longer match the tag.
- **The upgrade job failed**: this is a real finding. Do not publish. Fix the cause, then publish the fix as the next patch version (`X.Y.Z+1`): images already pushed under the failed version must not be released.
- **`release` failed after creating the release or part of its assets**: delete the release (`gh release delete vX.Y.Z`, keep the tag) and re-run the failed job. A release must hold the four assets or none.
- **A published release is wrong**: do not edit or replace its assets and do not move the tag. Delete the release if nobody installed it yet, otherwise publish a fixed patch version and say so in its notes.
