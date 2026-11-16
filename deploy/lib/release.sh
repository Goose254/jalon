# shellcheck shell=bash
# shellcheck disable=SC2154
# Finding, downloading and verifying releases. Sourced by the jalon script. Needs common.sh.
#
# Nothing from a release is used before its signature has been verified against the identity of the release workflow
# of the repository: the archive with cosign verify-blob, each image with cosign verify on its digest.

REPOSITORY="Goose254/jalon"
IMAGE_REGISTRY="ghcr.io/goose254"
OIDC_ISSUER_GITHUB="https://token.actions.githubusercontent.com"
# Files every release bundle carries at its root, next to release.json and the lib/ directory.
STACK_FILES=(compose.yaml Caddyfile env.example jalon)

require_release_tools() {
  local tool
  for tool in curl tar; do
    command -v "$tool" >/dev/null 2>&1 || die "$tool is required to download a release. Nothing was changed."
  done
  command -v cosign >/dev/null 2>&1 \
    || die "cosign is required to verify a release and was not found. Install it from https://docs.sigstore.dev/cosign/system_config/installation/ and run the update again. Nothing was changed."
}

release_identity() { printf 'https://github.com/%s/.github/workflows/release.yml@refs/tags/v%s' "$REPOSITORY" "$1"; }

# json_get FILE KEY: the string value of KEY in a small JSON file (keys are unique in release.json).
json_get() {
  tr -d '\n' <"$1" | sed -n "s/.*\"$2\"[[:space:]]*:[[:space:]]*\"\\([^\"]*\\)\".*/\\1/p"
}

# latest_release: version of the latest release of the repository.
latest_release() {
  local version
  version="$(curl -fsSL "https://api.github.com/repos/$REPOSITORY/releases/latest" \
    | sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"v\{0,1\}\([^"]*\)".*/\1/p' | head -n 1)" || true
  is_version "$version" || die "No release of $REPOSITORY could be found (none published, or the list is unreachable). Nothing was changed."
  printf '%s' "$version"
}

# verify_bundle VERSION ARCHIVE SIGNATURE: verifies the signature of ARCHIVE against the identity of the release
# workflow for VERSION, unpacks it into $WORK/release/VERSION/bundle and checks its content. Stops the update on any
# failure.
verify_bundle() {
  local version="$1" archive="$2" signature="$3" dest="$WORK/release/$1" file
  info "Verifying the signature of release $version..."
  cosign verify-blob --bundle "$signature" \
    --certificate-identity "$(release_identity "$version")" \
    --certificate-oidc-issuer "$OIDC_ISSUER_GITHUB" "$archive" >/dev/null 2>&1 \
    || die "The signature of release $version did not verify. Nothing was changed."
  mkdir -p "$dest/bundle"
  tar -xzf "$archive" -C "$dest/bundle" || die "Release $version could not be unpacked. Nothing was changed."

  for file in "${STACK_FILES[@]}" release.json; do
    [ -f "$dest/bundle/$file" ] || die "Release $version is missing $file. Nothing was changed."
  done
  [ "$(json_get "$dest/bundle/release.json" version)" = "$version" ] \
    || die "release.json of release $version names another version. Nothing was changed."
  [[ "$(json_get "$dest/bundle/release.json" api)" =~ ^$IMAGE_REGISTRY/jalon-api@sha256:[0-9a-f]{64}$ ]] \
    && [[ "$(json_get "$dest/bundle/release.json" web)" =~ ^$IMAGE_REGISTRY/jalon-web@sha256:[0-9a-f]{64}$ ]] \
    || die "release.json of release $version does not name the expected images. Nothing was changed."
  is_version "$(json_get "$dest/bundle/release.json" minUpgradeFrom)" \
    || die "release.json of release $version has no valid minUpgradeFrom. Nothing was changed."
}

# fetch_release VERSION: downloads the release bundle into $WORK/release/VERSION/ and verifies it.
fetch_release() {
  local version="$1" dest="$WORK/release/$1" archive base
  archive="$dest/jalon-$version.tar.gz"
  base="https://github.com/$REPOSITORY/releases/download/v$version"
  mkdir -p "$dest"
  info "Downloading release $version..."
  curl -fsSL -o "$archive" "$base/jalon-$version.tar.gz" \
    || die "Cannot download $base/jalon-$version.tar.gz. Release $version does not exist or is unreachable. Nothing was changed."
  curl -fsSL -o "$archive.sigstore.json" "$base/jalon-$version.tar.gz.sigstore.json" \
    || die "Cannot download the signature of release $version. Nothing was changed."
  verify_bundle "$version" "$archive" "$archive.sigstore.json"
}

# bundle_version ARCHIVE: the version named by the release.json inside a bundle on disk. Read before verification
# only to know which signing identity to expect; nothing else is taken from the archive until it has verified.
bundle_version() {
  local version
  version="$(tar -xzOf "$1" release.json 2>/dev/null | tr -d '\n' \
    | sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')" || true
  is_version "$version" || die "$1 is not a release bundle: no valid release.json. Nothing was changed."
  printf '%s' "$version"
}

# release_dir VERSION: where fetch_release unpacked VERSION.
release_dir() { printf '%s/release/%s/bundle' "$WORK" "$1"; }

# pull_verified_image REF VERSION: verifies the signature of the image digest REF, then pulls it.
pull_verified_image() {
  info "Verifying $1..."
  cosign verify --certificate-identity "$(release_identity "$2")" \
    --certificate-oidc-issuer "$OIDC_ISSUER_GITHUB" "$1" >/dev/null 2>&1 \
    || die "The signature of $1 did not verify. Nothing was changed."
  docker pull -q "$1" >/dev/null || die "Cannot pull $1. Nothing was changed."
}

# plan_release_path TARGET INSTALLED [given]: fetches and verifies TARGET and, while the installed version is older than the
# oldest version a release can upgrade from, the release that version names, and so on. Sets UPDATE_PATH to the
# versions to install, oldest first.
plan_release_path() {
  local version="$1" installed="$2" given="${3:-}" min depth=0
  UPDATE_PATH=""
  while :; do
    # With a bundle on disk the target is already verified and unpacked.
    if [ -z "$given" ] || [ "$version" != "$1" ]; then
      fetch_release "$version"
    fi
    UPDATE_PATH="$version $UPDATE_PATH"
    min="$(json_get "$(release_dir "$version")/release.json" minUpgradeFrom)"
    if ! version_lt "$installed" "$min"; then
      break
    fi
    depth=$((depth + 1))
    [ "$depth" -le 10 ] || die "The upgrade path from $installed is longer than ten releases. Nothing was changed."
    version_lt "$min" "$version" || die "Release $version declares minUpgradeFrom $min, which is not older than itself. Nothing was changed."
    version="$min"
  done
}
