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

# backup_into TARGET: writes the database dump, the attachments archive, the installed version and the checksums of
# the two data files into the new directory TARGET (mode 700). The stack must be running. .env is never copied: it
# holds the secrets.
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
  (cd "$target" && sha256sum database.dump attachments.tar.gz >checksums) || return 1
  chmod 600 "$target"/*
}

# backup_checksums_ok BACKUP: true when the checksums file of BACKUP matches its data files, or when there is none (a
# backup made before they were recorded).
backup_checksums_ok() {
  [ -f "$1/checksums" ] || return 0
  (cd "$1" && sha256sum -c --quiet checksums >/dev/null 2>&1)
}

# postgres_image: the image of the postgres service, read from the stack file (the stack need not be running).
postgres_image() {
  compose config --images 2>/dev/null | grep -E '(^|/)postgres:' | head -n 1
}

# sealed_secrets_report: opens every stored sealed secret (second-factor secrets, webhook secrets, GitLab tokens and
# link secrets) with the key the api of this stack runs with, and prints "<opened> <failed>". Nothing is printed of
# the secrets themselves. Needs the database and the api running.
sealed_secrets_report() {
  compose exec -T postgres psql -U jalon -d jalon -At -F "$(printf '\t')" -c "
    SELECT 'totp', secret_encrypted FROM totp_credential
    UNION ALL SELECT 'webhook', secret_sealed FROM webhook
    UNION ALL SELECT 'gitlab connection', token_sealed FROM gitlab_connection
    UNION ALL SELECT 'gitlab link', hook_secret_sealed FROM gitlab_link WHERE hook_secret_sealed IS NOT NULL" \
    | compose exec -T api node -e "
      import('/app/dist/crypto/secret-box.js').then(async ({ open }) => {
        const key = Buffer.from(process.env.APP_ENCRYPTION_KEY ?? '', 'base64')
        let input = ''
        for await (const chunk of process.stdin) input += chunk
        let opened = 0
        let failed = 0
        for (const line of input.split('\\n')) {
          if (line === '') continue
          try {
            open(line.slice(line.indexOf('\\t') + 1), key)
            opened += 1
          } catch {
            failed += 1
          }
        }
        console.log(opened + ' ' + failed)
      })"
}

# attachment_manifest_report [full]: checks every attachment row of the database against the files of the attachments
# volume (the database holds each file's key, size and sha256) and prints "<rows> <missing> <differing>". With "full"
# the sha256 of every file is recomputed; without it only presence and size are compared.
attachment_manifest_report() {
  local volume mode="${1:-quick}"
  volume="$(attachments_volume)"
  [ -n "$volume" ] || return 1
  compose exec -T postgres psql -U jalon -d jalon -At -F ' ' -c '
    SELECT storage_key, size, sha256 FROM issue_attachment
    UNION ALL SELECT storage_key, size, sha256 FROM page_attachment' \
    | docker run --rm -i --network none --read-only --cap-drop ALL --security-opt no-new-privileges:true \
      -v "$volume:/source:ro" -e "MODE=$mode" --entrypoint sh "$(env_get JALON_API_IMAGE)" -c '
        rows=0 missing=0 differing=0
        while read -r key size sum; do
          rows=$((rows + 1))
          file="/source/${key%${key#??}}/$key"
          if [ ! -f "$file" ]; then
            missing=$((missing + 1))
          elif [ "$(stat -c %s "$file")" != "$size" ]; then
            differing=$((differing + 1))
          elif [ "$MODE" = full ] && [ "$(sha256sum "$file" | cut -d" " -f1)" != "$sum" ]; then
            differing=$((differing + 1))
          fi
        done
        echo "$rows $missing $differing"'
}

# verify_backup BACKUP: checks that BACKUP is complete and can be restored, without touching the running stack: the
# files, the version, the checksums, the attachments archive, and the database dump (listed by pg_restore in a
# throwaway container with no network). Prints one result line per check; returns non-zero when one fails.
verify_backup() {
  local dir="$1" backup_version running image toc files unsafe tables
  running="$(env_get JALON_VERSION)"

  if [ ! -f "$dir/database.dump" ] || [ ! -f "$dir/attachments.tar.gz" ]; then
    check_fail "database.dump or attachments.tar.gz is missing: this is not a complete backup. Take another with jalon backup."
    return 1
  fi
  check_ok "Files: database.dump $(du -h "$dir/database.dump" | cut -f1), attachments.tar.gz $(du -h "$dir/attachments.tar.gz" | cut -f1)."

  backup_version="$(tr -d '[:space:]' <"$dir/version" 2>/dev/null || true)"
  if [ -z "$backup_version" ]; then
    check_warn "Version: not recorded. Restoring it needs --force."
  elif [ "$backup_version" = "$running" ]; then
    check_ok "Version: $backup_version, the version that is running."
  else
    check_warn "Version: $backup_version, but $running is running. Restore it on a stack at $backup_version, or use --force and expect the application to refuse the schema."
  fi

  if [ ! -f "$dir/checksums" ]; then
    check_warn "Checksums: none recorded (backup made by an older version). Only the structure of the files is checked."
  elif backup_checksums_ok "$dir"; then
    check_ok "Checksums: both data files match the checksums recorded at backup time."
  else
    check_fail "Checksums: a data file differs from what was backed up (damaged or truncated copy). Copy the backup again from its source."
  fi

  files="$(mktemp)"
  if gzip -t "$dir/attachments.tar.gz" 2>/dev/null && tar -tzf "$dir/attachments.tar.gz" >"$files" 2>/dev/null; then
    unsafe="$(grep -cE '^/|(^|/)\.\.(/|$)' "$files" || true)"
    if [ "$unsafe" -gt 0 ]; then
      check_fail "Attachments: the archive holds $unsafe entries with an absolute or parent path. Do not restore it."
    else
      check_ok "Attachments: the archive reads cleanly and holds $(grep -vc '/$' "$files" || true) files."
    fi
  else
    check_fail "Attachments: attachments.tar.gz is not a readable archive. Take another backup."
  fi
  rm -f "$files"

  image="$(postgres_image || true)"
  if [ -z "$image" ]; then
    check_warn "Database dump: the postgres image could not be found in the stack file, so the dump was not read."
    return "$((CHECK_FAIL > 0))"
  fi
  toc="$(mktemp)"
  if docker run --rm -i --network none --read-only --cap-drop ALL --security-opt no-new-privileges:true \
    --entrypoint pg_restore "$image" --list <"$dir/database.dump" >"$toc" 2>/dev/null; then
    tables="$(grep -c ' TABLE DATA ' "$toc" || true)"
    if grep -q ' TABLE DATA public _prisma_migrations ' "$toc" && [ "$tables" -gt 1 ]; then
      check_ok "Database dump: pg_restore lists it ($tables tables with data, migration history included)."
    else
      check_fail "Database dump: it lists, but holds no migration history or no table data. Take another backup."
    fi
  else
    check_fail "Database dump: pg_restore cannot read database.dump. Take another backup."
  fi
  rm -f "$toc"
  return "$((CHECK_FAIL > 0))"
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

cmd_backup_verify() {
  [ "$#" -eq 1 ] || die "Usage: jalon backup verify <backup directory>"
  local dir
  dir="$(cd "$1" 2>/dev/null && pwd)" || die "Not a directory: $1"
  info "Verifying $dir (the running stack is not touched)..."
  if verify_backup "$dir"; then
    check_summary
    info "The backup is complete. jalon restore <directory> --to-scratch proves it loads."
  else
    check_summary
    die "The backup is not usable."
  fi
}

cmd_backup() {
  local target
  case "${1:-}" in
    "") ;;
    verify)
      shift
      cmd_backup_verify "$@"
      return
      ;;
    *) die "Usage: jalon backup [verify <backup directory>]" ;;
  esac
  target="$DIR/backups/$(date -u +%Y%m%dT%H%M%SZ)"
  if ! backup_into "$target"; then
    rm -rf "$target"
    die "The backup failed."
  fi
  printf 'Backup written to %s\n' "$target"
}

cmd_restore() {
  local source="" assume_yes=0 force=0 scratch=0 arg backup_version running answer safety
  for arg in "$@"; do
    case "$arg" in
      --yes | -y) assume_yes=1 ;;
      --force) force=1 ;;
      --to-scratch) scratch=1 ;;
      -*) die "Unknown option: $arg" ;;
      *)
        [ -z "$source" ] || die "Usage: jalon restore <backup directory> [--yes] [--force] [--to-scratch]"
        source="$arg"
        ;;
    esac
  done
  [ -n "$source" ] || die "Usage: jalon restore <backup directory> [--yes] [--force] [--to-scratch]"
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

  # The checks of jalon backup verify, run before anything is stopped: a damaged backup must not cost a stop.
  if ! (verify_backup "$source") >/dev/null; then
    [ "$force" -eq 1 ] || die "This backup failed its checks, so nothing was stopped or changed. Run jalon backup verify $source for details, or use --force to restore it anyway."
    warn "The backup failed its checks."
  fi

  if [ "$scratch" -eq 1 ]; then
    restore_to_scratch "$source" "$backup_version"
    return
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
