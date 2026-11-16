# shellcheck shell=bash
# shellcheck disable=SC2154
# Backup and restore. Sourced by the jalon script. Needs common.sh.

# attachments_volume: name of the attachments volume of this installation.
attachments_volume() {
  local project
  project="$(env_get COMPOSE_PROJECT_NAME)"
  docker volume ls -q \
    --filter "label=com.docker.compose.project=${project:-jalon}" \
    --filter "label=com.docker.compose.volume=attachments" | head -n 1
}

# backup_into TARGET: writes the database dump, the attachments archive and the installed version into the new
# directory TARGET (mode 700). The stack must be running. .env is never copied: it holds the secrets.
backup_into() {
  local target="$1" volume
  mkdir -p "$DIR/backups"
  chmod 700 "$DIR/backups"
  mkdir -m 700 "$target" || return 1

  if ! compose exec -T postgres pg_dump -U jalon -d jalon --format=custom >"$target/database.dump"; then
    warn "The database dump failed. Is the database running?"
    return 1
  fi

  volume="$(attachments_volume)"
  if [ -z "$volume" ]; then
    warn "The attachments volume was not found."
    return 1
  fi
  # The api image carries tar and runs unprivileged: it reads the volume without another image to pull.
  if ! docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges:true \
    -v "$volume:/source:ro" --entrypoint tar "$(env_get JALON_API_IMAGE)" -C /source -czf - . >"$target/attachments.tar.gz"; then
    warn "The attachments archive failed."
    return 1
  fi

  env_get JALON_VERSION >"$target/version"
  printf '\n' >>"$target/version"
  chmod 600 "$target"/*
}

# restore_database BACKUP: loads the dump into a fresh database, then swaps it in for the live one. A dump that does
# not load leaves the live database untouched. The api must be stopped.
restore_database() {
  local dump="$1/database.dump"
  local -a psql=(compose exec -T postgres psql -U jalon -d postgres -v ON_ERROR_STOP=1 -q)
  "${psql[@]}" -c 'DROP DATABASE IF EXISTS jalon_restore' -c 'CREATE DATABASE jalon_restore OWNER jalon' || return 1
  if ! compose exec -T postgres pg_restore -U jalon -d jalon_restore --no-owner --exit-on-error <"$dump"; then
    "${psql[@]}" -c 'DROP DATABASE IF EXISTS jalon_restore' || true
    return 1
  fi
  "${psql[@]}" -c 'DROP DATABASE jalon WITH (FORCE)' -c 'ALTER DATABASE jalon_restore RENAME TO jalon' || return 1
}

# restore_attachments BACKUP: replaces the content of the attachments volume with the archive.
restore_attachments() {
  local volume
  volume="$(attachments_volume)"
  [ -n "$volume" ] || return 1
  docker run --rm -i --network none --read-only --cap-drop ALL --security-opt no-new-privileges:true \
    -v "$volume:/target" --entrypoint sh "$(env_get JALON_API_IMAGE)" \
    -c 'find /target -mindepth 1 -delete && tar -xzf - -C /target' <"$1/attachments.tar.gz"
}

cmd_backup() {
  local target
  target="$DIR/backups/$(date -u +%Y%m%dT%H%M%SZ)"
  if ! backup_into "$target"; then
    rm -rf "$target"
    die "The backup failed."
  fi
  printf 'Backup written to %s\n' "$target"
}

cmd_restore() {
  local source="" assume_yes=0 force=0 arg backup_version running answer safety
  for arg in "$@"; do
    case "$arg" in
      --yes | -y) assume_yes=1 ;;
      --force) force=1 ;;
      -*) die "Unknown option: $arg" ;;
      *)
        [ -z "$source" ] || die "Usage: jalon restore <backup directory> [--yes] [--force]"
        source="$arg"
        ;;
    esac
  done
  [ -n "$source" ] || die "Usage: jalon restore <backup directory> [--yes] [--force]"
  source="$(cd "$source" 2>/dev/null && pwd)" || die "Not a directory: $source"
  [ -f "$source/database.dump" ] && [ -f "$source/attachments.tar.gz" ] \
    || die "$source is not a Jalon backup: database.dump or attachments.tar.gz is missing."

  running="$(env_get JALON_VERSION)"
  backup_version="$(tr -d '[:space:]' <"$source/version" 2>/dev/null || true)"
  if [ -z "$backup_version" ]; then
    [ "$force" -eq 1 ] || die "This backup records no version, so it cannot be matched to the running version $running. Use --force to restore it anyway."
  elif [ "$backup_version" != "$running" ]; then
    [ "$force" -eq 1 ] || die "This backup was taken at version $backup_version but version $running is running. Restoring it needs the same version. Use --force to restore it anyway (the application may then refuse to start)."
  fi

  if [ "$assume_yes" -eq 0 ]; then
    [ -t 0 ] || die "No terminal to ask for confirmation on. Pass --yes to confirm."
    printf 'This replaces the database and the attachments with the backup in %s.\n' "$source"
    printf 'Everything written since that backup is lost; the application is stopped meanwhile.\n'
    read -r -p "Restore? [y/N]: " answer
    case "$answer" in
      y | Y | yes | YES) ;;
      *) die "Cancelled." ;;
    esac
  fi

  acquire_lock
  trap release_lock EXIT

  info "Stopping the application..."
  compose up -d --wait postgres || die "The database could not be started."
  compose stop web api || die "The application could not be stopped."

  # A safety copy of what is about to be replaced.
  safety="$DIR/backups/$(date -u +%Y%m%dT%H%M%SZ)-pre-restore"
  if backup_into "$safety"; then
    info "Current state kept in $safety"
  else
    rm -rf "$safety"
    [ "$force" -eq 1 ] || die "Could not take a safety backup of the current state; nothing was changed. Use --force to restore without it."
    warn "No safety backup of the current state."
  fi

  info "Restoring the database..."
  restore_database "$source" || die "The database restore failed; the live database was not replaced. The application is stopped: run jalon start."
  info "Restoring the attachments..."
  restore_attachments "$source" || die "The attachments restore failed after the database was restored. Run jalon restore again, or restore $source/attachments.tar.gz by hand."

  info "Starting the application..."
  start_stack || die "The application did not become healthy after the restore. See: jalon logs api"
  info "Restored from $source (version ${backup_version:-unknown})."
}
