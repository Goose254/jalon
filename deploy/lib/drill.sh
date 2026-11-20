# shellcheck shell=bash
# shellcheck disable=SC2154
# Restore drill: jalon restore <backup> --to-scratch. Sourced by the jalon script. Needs common.sh and backup.sh.
#
# The backup is loaded into a throwaway Docker Compose project (jalon-drill-<timestamp>) built from the stack file of
# this installation: its own volumes, no published port and no route out, so it cannot reach the running stack, send
# a webhook or a mail, or answer anyone. The migrations check, a health check and counts are printed, then the whole
# project is removed.

DRILL_PREFIX="jalon-drill"

# drill_run SOURCE PROJECT: the steps of the drill, in the scratch stack. DIR, ENV_FILE and compose point to the
# scratch project (see restore_to_scratch). Runs inside a subshell started in a condition, where errexit is off: every
# command is checked by hand. Returns non-zero when a check failed.
drill_run() {
  local source="$1" output status counts manifest opened failed rows missing differing

  info "Starting the scratch stack (database and Valkey)..."
  compose up -d --wait --wait-timeout "$WAIT_TIMEOUT" postgres valkey >/dev/null 2>&1 \
    || { check_fail "Scratch stack: the database or Valkey did not start. Is there disk space and memory for a second stack?"; return 1; }
  compose create api >/dev/null 2>&1 \
    || { check_fail "Scratch stack: the api container could not be created."; return 1; }

  info "Restoring the database and the attachments..."
  restore_database "$source" >/dev/null \
    || { check_fail "Database: pg_restore could not load database.dump into the scratch database. Take another backup."; return 1; }
  restore_attachments "$source" >/dev/null \
    || { check_fail "Attachments: attachments.tar.gz could not be unpacked into the scratch volume."; return 1; }
  check_ok "Restore: the database and the attachments loaded into the scratch stack."

  info "Applying the migrations and starting the api..."
  if output="$(compose run --rm migrate 2>&1)"; then
    check_ok "Migrations: $(printf '%s\n' "$output" | grep -E 'No pending migrations|successfully applied' | head -n 1 | sed 's/^ *//' || true)"
  else
    check_fail "Migrations: the migration step failed on the restored database."
    printf '%s\n' "$output" | tail -n 5 >&2
    return 1
  fi
  if compose up -d --wait --wait-timeout "$WAIT_TIMEOUT" api >/dev/null 2>&1; then
    check_ok "API: started on the restored database (it checks its schema before listening) and passed its health check."
  else
    check_fail "API: it did not start or become healthy on the restored database. Its last log lines follow."
    compose logs --no-color --tail 10 api >&2 || true
    return 1
  fi
  if output="$(compose exec -T api wget -q -O- http://127.0.0.1:3000/healthz 2>&1)"; then
    check_ok "Health: $output"
  else
    check_fail "Health: /healthz did not answer ok ($output)."
  fi

  counts="$(compose exec -T postgres psql -U jalon -d jalon -At -F '|' <<'SQL' 2>/dev/null | cut -d '|' -f 2- | sed 's/|/ /' | paste -sd ',' - | sed 's/,/, /g'
SELECT 1, 'users', count(*) FROM "user"
UNION ALL SELECT 2, 'projects', count(*) FROM project
UNION ALL SELECT 3, 'tickets', count(*) FROM issue
UNION ALL SELECT 4, 'ticket attachments', count(*) FROM issue_attachment
UNION ALL SELECT 5, 'spaces', count(*) FROM space
UNION ALL SELECT 6, 'pages', count(*) FROM page
UNION ALL SELECT 7, 'page attachments', count(*) FROM page_attachment
UNION ALL SELECT 8, 'audit events', count(*) FROM audit_event
ORDER BY 1;
SQL
)" || counts=""
  if [ -n "$counts" ]; then
    check_ok "Counts: $counts."
  else
    check_fail "Counts: the restored database could not be read."
  fi

  manifest="$(attachment_manifest_report full 2>/dev/null)" || manifest=""
  if [ -z "$manifest" ]; then
    check_fail "Attachment files: they could not be compared with the database."
  else
    read -r rows missing differing <<<"$manifest"
    if [ "$missing" -eq 0 ] && [ "$differing" -eq 0 ]; then
      check_ok "Attachment files: all $rows files named by the database are present and match their size and sha256."
    else
      check_fail "Attachment files: of $rows files named by the database, $missing are missing and $differing differ. This backup loses attachments."
    fi
  fi

  status="$(sealed_secrets_report 2>/dev/null)" || status=""
  if [ -z "$status" ]; then
    check_fail "Secrets: the stored secrets could not be read."
  else
    read -r opened failed <<<"$status"
    if [ "$failed" -eq 0 ]; then
      check_ok "Secrets: the encryption key of .env opens all $opened stored secrets."
    else
      check_fail "Secrets: the encryption key of .env opens $opened stored secrets and fails on $failed. Is APP_ENCRYPTION_KEY the one in use when the backup was taken?"
    fi
  fi
  return "$((CHECK_FAIL > 0))"
}

# restore_to_scratch BACKUP VERSION: runs the drill and removes the scratch project whatever the outcome. Touches
# nothing of the running stack; returns non-zero when a check failed.
restore_to_scratch() {
  local source="$1" backup_version="$2" real="$DIR" project scratch
  project="$DRILL_PREFIX-$(date -u +%Y%m%d%H%M%S)"
  scratch="$(mktemp -d)" || die "Cannot create a scratch directory."
  info "Restore drill of $source (version ${backup_version:-unknown}) in the throwaway project $project."

  (
    # Nothing from the caller's environment may point the scratch project at the live one.
    unset COMPOSE_PROJECT_NAME COMPOSE_FILE COMPOSE_ENV_FILES COMPOSE_PROFILES
    DIR="$scratch"
    # shellcheck disable=SC2034 # read by env_get and the other helpers of common.sh
    ENV_FILE="$scratch/.env"
    compose() { docker compose -p "$project" --project-directory "$scratch" -f "$scratch/compose.yaml" "$@"; }
    teardown() {
      info "Removing the scratch stack..."
      compose down -v --remove-orphans >/dev/null 2>&1 || warn "The scratch project $project could not be fully removed: docker compose -p $project down -v"
      rm -rf "$scratch"
    }
    trap teardown EXIT
    trap 'exit 130' INT TERM HUP

    # The same stack file without the egress network (the only route out), and the same .env under another project name.
    sed '/^      - egress$/d' "$real/compose.yaml" >"$scratch/compose.yaml" || exit 1
    if grep -q '^      - egress$' "$scratch/compose.yaml"; then
      die "The scratch stack would keep a route out; refusing to start it."
    fi
    cp "$real/Caddyfile" "$scratch/Caddyfile" || exit 1
    (
      umask 077
      grep -v '^COMPOSE_PROJECT_NAME=' "$real/.env" >"$scratch/.env"
      printf 'COMPOSE_PROJECT_NAME=%s\n' "$project" >>"$scratch/.env"
    ) || exit 1

    SECONDS=0
    if drill_run "$source"; then
      check_summary
      info "Drill passed in ${SECONDS}s: the backup restores, the schema matches and the application starts on it."
    else
      check_summary
      printf 'Error: The drill failed: do not rely on this backup.\n' >&2
      exit 1
    fi
  )
}
