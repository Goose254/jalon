# shellcheck shell=bash
# shellcheck disable=SC2154
# jalon update. Sourced by the jalon script. Needs common.sh, backup.sh and release.sh.
#
# Steps of one update (a "hop"); each stops the update when it fails, and from step 5 a failure rolls back:
#   1 resolve the target, download and verify the release      5 stop web and api
#   2 upgrade path through minUpgradeFrom                      6 run the migrations with the new image
#   3 get the new images before touching anything              7 start and wait for health
#   4 back up into backups/<timestamp>-pre-update/             8 on failure of 6 or 7: roll back
# Nothing runs or changes before step 5, so an interruption before it is harmless.

KEEP_UPDATE_BACKUPS=5

# install_stack_files SOURCE: puts the stack files and lib/ of SOURCE in the installation directory. Each file is
# swapped in by rename, so the running script keeps reading its own copy.
install_stack_files() {
  local file mode
  for file in "${STACK_FILES[@]}"; do
    mode=644
    [ "$file" != "jalon" ] || mode=755
    cp "$1/$file" "$DIR/.$file.new" || return 1
    chmod "$mode" "$DIR/.$file.new" || return 1
    mv "$DIR/.$file.new" "$DIR/$file" || return 1
  done
  if [ -d "$1/lib" ]; then
    rm -rf "$DIR/.lib.new" "$DIR/.lib.old"
    cp -R "$1/lib" "$DIR/.lib.new" || return 1
    mv "$DIR/lib" "$DIR/.lib.old" || return 1
    mv "$DIR/.lib.new" "$DIR/lib" || return 1
    rm -rf "$DIR/.lib.old"
  fi
}

prune_update_backups() {
  find "$DIR/backups" -maxdepth 1 -type d -name '????????T??????Z-pre-update' | sort -r \
    | tail -n +$((KEEP_UPDATE_BACKUPS + 1)) | while read -r old; do
      rm -rf "$old"
    done
}

# build_images TAG CHECKOUT: builds both images from a checkout, tagged jalon-api:TAG and jalon-web:TAG.
build_images() {
  local name
  for name in api web; do
    info "Building jalon-$name:$1 from $2..."
    docker build -q -f "$2/docker/$name/Dockerfile" -t "jalon-$name:$1" "$2" >/dev/null \
      || die "The build of jalon-$name failed. Nothing was changed."
  done
}

# Previous state, kept for the rollback. The stack files go to a private directory; .env is never copied, only the
# three values an update changes.
PREV_DIR="$DIR/.update-previous"
PREV_VERSION=""
PREV_API_IMAGE=""
PREV_WEB_IMAGE=""
UPDATE_BACKUP=""
FAILED_STEP=""
MIGRATION_STARTED=0

# switch_and_run TARGET STAGE API_IMAGE WEB_IMAGE: steps 5 to 7. Returns non-zero, with FAILED_STEP set, on failure.
# Runs inside a condition, where errexit is off: every command is checked by hand.
switch_and_run() {
  local target="$1" stage="$2"
  FAILED_STEP="5 (stopping the application)"
  info "Stopping the application (the proxy keeps answering with a maintenance page)..."
  compose stop web api || return 1

  install_stack_files "$stage" || return 1
  env_set JALON_VERSION "$target" || return 1
  env_set JALON_API_IMAGE "$3" || return 1
  env_set JALON_WEB_IMAGE "$4" || return 1

  FAILED_STEP="6 (database migrations)"
  MIGRATION_STARTED=1
  info "Applying the database migrations..."
  compose run --rm migrate || return 1

  FAILED_STEP="7 (starting and health check)"
  info "Starting version $target and waiting for it to be healthy..."
  start_stack || {
    warn "Last lines of the api log:"
    compose logs --no-color --tail 15 api >&2 || true
    return 1
  }
  # The proxy reads its Caddyfile at start; a changed file needs a new container.
  if ! cmp -s "$PREV_DIR/Caddyfile" "$DIR/Caddyfile"; then
    compose up -d --wait --wait-timeout "$WAIT_TIMEOUT" --force-recreate --no-deps proxy || return 1
  fi
}

# rollback: puts the previous stack files and .env values back, restores the database and the attachments from the
# backup of step 4 when the migrations had begun, and starts the previous version. Returns non-zero when that fails.
rollback() {
  local proxy_changed=0
  cmp -s "$PREV_DIR/Caddyfile" "$DIR/Caddyfile" || proxy_changed=1
  compose stop web api || return 1
  install_stack_files "$PREV_DIR" || return 1
  env_set JALON_VERSION "$PREV_VERSION" || return 1
  env_set JALON_API_IMAGE "$PREV_API_IMAGE" || return 1
  env_set JALON_WEB_IMAGE "$PREV_WEB_IMAGE" || return 1
  if [ "$MIGRATION_STARTED" -eq 1 ]; then
    info "Restoring the database from $UPDATE_BACKUP..."
    restore_database "$UPDATE_BACKUP" || return 1
    restore_attachments "$UPDATE_BACKUP" || return 1
  fi
  info "Starting version $PREV_VERSION again..."
  start_stack || return 1
  if [ "$proxy_changed" -eq 1 ]; then
    compose up -d --wait --wait-timeout "$WAIT_TIMEOUT" --force-recreate --no-deps proxy || return 1
  fi
}

# apply_hop TARGET STAGE API_IMAGE WEB_IMAGE [CHECKOUT]: one update to TARGET. STAGE is the directory holding the new
# stack files. With CHECKOUT the images are built from it; otherwise they are verified and pulled.
apply_hop() {
  local target="$1" stage="$2" api_image="$3" web_image="$4" checkout="${5:-}" stamp

  info "== Updating $(env_get JALON_VERSION) -> $target =="

  # Step 3: new images, before anything running is touched.
  if [ -n "$checkout" ]; then
    build_images "${api_image#jalon-api:}" "$checkout"
  else
    pull_verified_image "$api_image" "$target"
    pull_verified_image "$web_image" "$target"
  fi

  # Step 4: backup.
  compose up -d --wait --wait-timeout "$WAIT_TIMEOUT" postgres || die "The database is not running and could not be started. Nothing was changed."
  stamp="$(date -u +%Y%m%dT%H%M%SZ)"
  UPDATE_BACKUP="$DIR/backups/$stamp-pre-update"
  info "Backing up into $UPDATE_BACKUP..."
  if ! backup_into "$UPDATE_BACKUP"; then
    rm -rf "$UPDATE_BACKUP"
    die "The backup failed. Nothing was changed."
  fi

  PREV_VERSION="$(env_get JALON_VERSION)"
  PREV_API_IMAGE="$(env_get JALON_API_IMAGE)"
  PREV_WEB_IMAGE="$(env_get JALON_WEB_IMAGE)"
  rm -rf "$PREV_DIR"
  mkdir -m 700 "$PREV_DIR"
  cp "$DIR/compose.yaml" "$DIR/Caddyfile" "$DIR/env.example" "$DIR/jalon" "$PREV_DIR/"
  cp -R "$DIR/lib" "$PREV_DIR/lib"

  # From here the installation changes: an interruption would leave it half switched, so signals are held back
  # until the update has finished or rolled back.
  trap 'warn "Interrupt ignored: the update is past the point where it can be stopped safely."' INT TERM HUP
  MIGRATION_STARTED=0
  if switch_and_run "$target" "$stage" "$api_image" "$web_image"; then
    trap - INT TERM HUP
    rm -rf "$PREV_DIR"
    prune_update_backups
    info "Updated to $target. Backup of the previous state: $UPDATE_BACKUP"
    return 0
  fi

  warn "Step $FAILED_STEP failed. Rolling back to $PREV_VERSION."
  if rollback; then
    trap - INT TERM HUP
    rm -rf "$PREV_DIR"
    {
      printf '\nUPDATE FAILED at step %s. Nothing was lost.\n' "$FAILED_STEP"
      printf '  Version %s is running again and healthy.\n' "$PREV_VERSION"
      if [ "$MIGRATION_STARTED" -eq 1 ]; then
        printf '  The database and the attachments were restored from %s.\n' "$UPDATE_BACKUP"
      fi
      printf '  Version %s was not installed. See the output above for the cause.\n' "$target"
    } >&2
    exit 1
  fi
  trap - INT TERM HUP
  {
    printf '\nUPDATE FAILED at step %s AND THE ROLLBACK FAILED.\n' "$FAILED_STEP"
    printf '  The application may be stopped. Your data is safe in %s.\n' "$UPDATE_BACKUP"
    printf '  Previous stack files are kept in %s.\n' "$PREV_DIR"
    printf '  To go back by hand: restore .env values JALON_VERSION=%s, JALON_API_IMAGE and JALON_WEB_IMAGE\n' "$PREV_VERSION"
    printf '  from before, then run: jalon restore %s --force\n' "$UPDATE_BACKUP"
  } >&2
  exit 2
}

cmd_update() {
  local checkout="" version="" bundle="" installed kind min hop arg path_text bundle_version_found build_tag
  while [ "$#" -gt 0 ]; do
    arg="$1"
    case "$arg" in
      --from-source)
        [ "$#" -ge 2 ] || die "Usage: jalon update --from-source <checkout>"
        checkout="$2"
        shift 2
        ;;
      --bundle)
        [ "$#" -ge 2 ] || die "Usage: jalon update [version] --bundle <jalon-version.tar.gz>"
        bundle="$2"
        shift 2
        ;;
      -*) die "Unknown option: $arg" ;;
      *)
        [ -z "$version" ] || die "Usage: jalon update [version] | jalon update --from-source <checkout>"
        version="${arg#v}"
        shift
        ;;
    esac
  done
  [ -z "$checkout" ] || [ -z "$version" ] || die "--from-source takes the version from the checkout; give no version with it."
  [ -z "$checkout" ] || [ -z "$bundle" ] || die "--from-source and --bundle exclude each other."

  installed="$(env_get JALON_VERSION)"
  kind="$(env_get JALON_INSTALL_KIND)"
  [ -n "$installed" ] || die "$ENV_FILE has no JALON_VERSION."
  [ "$kind" = "source" ] || [ "$kind" = "release" ] \
    || die "$ENV_FILE has no JALON_INSTALL_KIND (source or release): this installation was made by an older installer and cannot be updated by this command."

  acquire_lock
  WORK="$(mktemp -d)"
  trap 'release_lock; rm -rf "$WORK"' EXIT

  if [ -n "$checkout" ]; then
    [ "$kind" = "source" ] || die "Only an installation made from source can be updated with --from-source. This one was made from a release: run jalon update [version]."
    checkout="$(cd "$checkout" 2>/dev/null && pwd)" || die "Not a directory: $checkout"
    [ -f "$checkout/deploy/compose.yaml" ] && [ -f "$checkout/package.json" ] && [ -f "$checkout/docker/api/Dockerfile" ] \
      || die "$checkout is not a checkout of the repository."
    version="$(sed -n 's/^  "version": "\([^"]*\)",$/\1/p' "$checkout/package.json" | head -n 1)"
    is_version "$version" || die "Cannot read the version from $checkout/package.json."
    min="$(tr -d '[:space:]' <"$checkout/deploy/min-upgrade-from" 2>/dev/null || true)"
    is_version "$min" || die "$checkout/deploy/min-upgrade-from is missing or invalid."
    warn "Building from a checkout: the images are not signed or verified."
  else
    [ "$kind" = "release" ] || die "This installation was made from source: update it with jalon update --from-source <checkout>."
    require_release_tools
    if [ -n "$bundle" ]; then
      [ -f "$bundle" ] || die "Bundle not found: $bundle"
      [ -f "$bundle.sigstore.json" ] || die "The signature $bundle.sigstore.json must sit beside the bundle. An unsigned bundle is never used. Nothing was changed."
      bundle_version_found="$(bundle_version "$bundle")"
      [ -z "$version" ] || [ "$version" = "$bundle_version_found" ] \
        || die "The bundle holds release $bundle_version_found, not $version. Nothing was changed."
      version="$bundle_version_found"
    else
      [ -n "$version" ] || version="$(latest_release)"
    fi
    is_version "$version" || die "Invalid version: $version"
  fi

  # Step 1: refuse a downgrade, stop when there is nothing to do.
  # A checkout of the same version is still an update: the code may have changed without a version bump.
  if [ "$version" = "$installed" ] && [ -z "$checkout" ]; then
    info "Already running $installed."
    return 0
  fi
  if version_lt "$version" "$installed"; then
    die "Version $version is older than the installed $installed. Downgrades are refused; use jalon restore with a backup to go back."
  fi

  if [ -n "$checkout" ]; then
    if version_lt "$installed" "$min"; then
      die "Version $version can only be installed from $min or later, and $installed is installed. Update through an intermediate release first."
    fi
    # Images of a same-version rebuild get their own tag, so the running ones stay available for the rollback.
    build_tag="$version"
    if [ "$version" = "$installed" ]; then
      build_tag="$version-$(date -u +%Y%m%dT%H%M%SZ)"
      info "Version $version is already installed: rebuilding it from the checkout as $build_tag."
    fi
    apply_hop "$version" "$checkout/deploy" "jalon-api:$build_tag" "jalon-web:$build_tag" "$checkout"
    return 0
  fi

  # Steps 1 and 2: fetch and verify the target and every intermediate release before anything is changed. A bundle
  # given on disk stands for the target; intermediate releases are still downloaded.
  if [ -n "$bundle" ]; then
    verify_bundle "$version" "$bundle" "$bundle.sigstore.json"
  fi
  plan_release_path "$version" "$installed" "${bundle:+given}"
  path_text="$installed"
  for hop in $UPDATE_PATH; do
    path_text="$path_text -> $hop"
  done
  info "Update path: $path_text"
  for hop in $UPDATE_PATH; do
    apply_hop "$hop" "$(release_dir "$hop")" \
      "$(json_get "$(release_dir "$hop")/release.json" api)" "$(json_get "$(release_dir "$hop")/release.json" web)"
  done
}
