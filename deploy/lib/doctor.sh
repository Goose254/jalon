# shellcheck shell=bash
# shellcheck disable=SC2154
# jalon doctor. Sourced by the jalon script. Needs common.sh and backup.sh.
#
# Reads the state of the installation and prints one line per check: OK, WARN (works, but needs attention) or FAIL
# (broken or about to break), each problem with what to do. It changes nothing. Exit status 1 when a check fails.

# Hours after which the last backup is reported as old; the variable can be set in the calling shell.
BACKUP_MAX_AGE_HOURS="${JALON_BACKUP_MAX_AGE_HOURS:-48}"

DOCTOR_DB_UP=0
DOCTOR_API_UP=0

# container_running SERVICE: true when the service has a running container.
container_running() {
  local id
  id="$(compose ps -q "$1" 2>/dev/null | head -n 1)"
  [ -n "$id" ] && [ "$(docker inspect -f '{{.State.Running}}' "$id" 2>/dev/null || true)" = "true" ]
}

doctor_services() {
  local service id state bad=""
  for service in proxy web api postgres valkey; do
    id="$(compose ps -a -q "$service" 2>/dev/null | head -n 1)"
    state=""
    if [ -n "$id" ]; then
      state="$(docker inspect -f '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$id" 2>/dev/null || true)"
    fi
    [ "$state" = "running healthy" ] || bad="$bad $service (${state:-no container})"
  done
  container_running postgres && DOCTOR_DB_UP=1
  container_running api && DOCTOR_API_UP=1
  if [ -z "$bad" ]; then
    check_ok "Services: proxy, web, api, postgres and valkey are running and healthy."
  else
    check_fail "Services not healthy:$bad. Run jalon start, then jalon logs <service>."
  fi
}

# One image per service: the container must run the image .env names, which is the installed version.
doctor_versions() {
  local service var ref id running_id configured_id mismatch=""
  for service in api web; do
    var="JALON_$(printf '%s' "$service" | tr '[:lower:]' '[:upper:]')_IMAGE"
    ref="$(env_get "$var")"
    id="$(compose ps -q "$service" 2>/dev/null | head -n 1)"
    [ -n "$id" ] || continue
    running_id="$(docker inspect -f '{{.Image}}' "$id" 2>/dev/null || true)"
    configured_id="$(docker image inspect -f '{{.Id}}' "$ref" 2>/dev/null || true)"
    if [ -z "$configured_id" ] || [ "$running_id" != "$configured_id" ]; then
      mismatch="$mismatch $service"
    fi
  done
  if [ -z "$mismatch" ]; then
    check_ok "Version: $(env_get JALON_VERSION) installed ($(env_get JALON_INSTALL_KIND)); the api and web containers run its images."
  else
    check_warn "Version: $(env_get JALON_VERSION) is installed, but the container of${mismatch} runs another image. Run jalon start to recreate it."
  fi
}

doctor_health() {
  if [ "$DOCTOR_API_UP" -eq 0 ]; then
    check_fail "Health: the api is not running. Run jalon start, then jalon logs api."
  elif compose exec -T api wget -q -O /dev/null http://127.0.0.1:3000/healthz >/dev/null 2>&1; then
    check_ok "Health: /healthz answers ok (database and Valkey both reachable from the api)."
  else
    check_fail "Health: /healthz does not answer ok: the database or Valkey is unreachable from the api. Run jalon logs api."
  fi
}

# The migrations the database holds against the ones the api image carries; the image is read without starting it.
doctor_migrations() {
  local applied carried lacks unknown
  if [ "$DOCTOR_DB_UP" -eq 0 ]; then
    check_fail "Migrations: the database is not running, so they cannot be compared. Run jalon start."
    return
  fi
  applied="$(compose exec -T postgres psql -U jalon -d jalon -At -c 'SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL' 2>/dev/null | LC_ALL=C sort || true)"
  carried="$(docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges:true \
    --entrypoint ls "$(env_get JALON_API_IMAGE)" /app/prisma/migrations 2>/dev/null | grep -E '^[0-9]{14}_' | LC_ALL=C sort || true)"
  if [ -z "$carried" ]; then
    check_warn "Migrations: the api image lists none, so they were not compared."
    return
  fi
  lacks="$(LC_ALL=C comm -13 <(printf '%s\n' "$applied") <(printf '%s\n' "$carried"))"
  unknown="$(LC_ALL=C comm -23 <(printf '%s\n' "$applied") <(printf '%s\n' "$carried") | grep -v '^$' || true)"
  if [ -n "$unknown" ]; then
    check_fail "Migrations: the database holds $(printf '%s\n' "$unknown" | wc -l | tr -d ' ') the image does not know (first: $(printf '%s\n' "$unknown" | head -n 1)). The image is older than the data: restore a backup taken at this version, or update."
  elif [ -n "$lacks" ]; then
    check_fail "Migrations: the database lacks $(printf '%s\n' "$lacks" | wc -l | tr -d ' ') the image carries (first: $(printf '%s\n' "$lacks" | head -n 1)). The api refuses to start. Run jalon start to apply them."
  else
    check_ok "Migrations: the database holds the $(printf '%s\n' "$carried" | wc -l | tr -d ' ') migrations of the image and no other."
  fi
}

doctor_secrets() {
  local report opened previous unreadable
  if [ "$DOCTOR_DB_UP" -eq 0 ] || [ "$DOCTOR_API_UP" -eq 0 ]; then
    check_warn "Secrets: not checked, the database or the api is not running."
    return
  fi
  report="$(sealed_secrets_counts 2>/dev/null)" || report=""
  if [ -z "$report" ]; then
    check_warn "Secrets: the stored secrets could not be read. Run jalon logs api."
    return
  fi
  read -r opened previous unreadable <<<"$report"
  if [ "$unreadable" -gt 0 ]; then
    check_fail "Secrets: the configured keys open $opened stored secrets and fail on $unreadable. They are not the keys those were sealed with: put the original key back in .env (APP_ENCRYPTION_KEY, or APP_ENCRYPTION_KEY_PREVIOUS during a rotation) and run jalon restart."
  elif [ -n "$(env_get APP_ENCRYPTION_KEY_PREVIOUS)" ]; then
    check_warn "Secrets: APP_ENCRYPTION_KEY_PREVIOUS is still set; $previous of $opened stored secrets open only with it. Run jalon secrets-rotate, then remove APP_ENCRYPTION_KEY_PREVIOUS from .env and run jalon restart."
  elif [ "$previous" -gt 0 ]; then
    check_warn "Secrets: $previous of $opened stored secrets open only with the previous key. Run jalon secrets-rotate."
  else
    check_ok "Secrets: APP_ENCRYPTION_KEY opens all $opened stored secrets."
  fi
}

# Scheduled maintenance: a job that has not succeeded for three of its own periods is late.
doctor_maintenance() {
  local rows late
  [ "$DOCTOR_DB_UP" -eq 1 ] || return 0
  rows="$(compose exec -T postgres psql -U jalon -d jalon -At -c 'SELECT count(*) FROM maintenance_job_run' 2>/dev/null || true)"
  if [ -z "$rows" ]; then
    check_warn "Maintenance: the job table could not be read."
    return
  fi
  if [ "$rows" -eq 0 ]; then
    check_warn "Maintenance: no job is registered yet. The api registers them when it starts: run jalon logs api if it has been up for a while."
    return
  fi
  late="$(compose exec -T postgres psql -U jalon -d jalon -At -F ' ' -c "
    SELECT job || ' (' || CASE WHEN last_success_at IS NULL THEN 'never succeeded' ELSE 'last success ' || to_char(last_success_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') || ' UTC' END || coalesce(', last error ' || last_code, '') || ')'
    FROM maintenance_job_run
    WHERE coalesce(last_success_at, created_at) < now() - 3 * every_seconds * interval '1 second'
    ORDER BY job" 2>/dev/null || true)"
  if [ -n "$late" ]; then
    check_warn "Maintenance: late: $(printf '%s' "$late" | tr '\n' ';'). Run jalon maintenance, then jalon logs api."
  else
    check_ok "Maintenance: $rows scheduled jobs, none late."
  fi
}

# Event outbox: the changes waiting to be handed to the webhooks. A parked one failed repeatedly; only counts are read.
doctor_outbox() {
  local counts parked waiting
  [ "$DOCTOR_DB_UP" -eq 1 ] || return 0
  counts="$(compose exec -T postgres psql -U jalon -d jalon -At -F ' ' -c "
    SELECT count(*) FILTER (WHERE parked_at IS NOT NULL),
           count(*) FILTER (WHERE parked_at IS NULL AND created_at < now() - interval '10 minutes')
    FROM domain_event_outbox
    WHERE processed_at IS NULL" 2>/dev/null || true)"
  if [ -z "$counts" ]; then
    check_warn "Event outbox: the table could not be read."
    return
  fi
  read -r parked waiting <<<"$counts"
  if [ "$parked" -gt 0 ]; then
    check_warn "Event outbox: $parked change(s) parked after repeated failures, so their webhooks were not queued. Run jalon logs api for the cause (the content is not shown here); see docs/operations.md."
  elif [ "$waiting" -gt 0 ]; then
    check_warn "Event outbox: $waiting change(s) waiting for more than 10 minutes. Run jalon logs api."
  else
    check_ok "Event outbox: nothing parked, nothing late."
  fi
}

doctor_monitoring() {
  if [ -z "$(env_get MONITORING_TOKEN)" ]; then
    check_warn "Monitoring: MONITORING_TOKEN is empty, so no uptime checker can call GET /api/monitoring/health (it answers 404). See jalon monitoring-url."
  else
    check_ok "Monitoring: the endpoint is on (jalon monitoring-url prints its address)."
  fi
}

doctor_mcp() {
  local metadata path hosts
  if [ "$(env_get MCP_ENABLED)" = "false" ]; then
    check_ok "MCP server: off (MCP_ENABLED=false), /api/mcp and the assistant sign-in addresses answer 404 to everybody."
    return
  fi
  if [ "$(env_get MCP_PERSONAL_ENABLED)" != "true" ]; then
    check_ok "MCP server: on at /api/mcp, for service account tokens only. Assistant sign-in is off (MCP_PERSONAL_ENABLED is not true): people cannot connect their own assistant. See docs/mcp.md before turning it on."
    return
  fi
  hosts="$(env_get MCP_PERSONAL_REDIRECT_HOSTS)"
  if [ -z "$hosts" ]; then
    check_ok "MCP server: on at /api/mcp, for service account tokens and for assistants people connect by signing in. Only assistants that answer on the person's own machine can register (MCP_PERSONAL_REDIRECT_HOSTS is empty)."
  else
    check_ok "MCP server: on at /api/mcp, for service account tokens and for assistants people connect by signing in. Web-hosted assistants allowed on: $hosts."
  fi
  if ! command -v curl >/dev/null 2>&1; then
    check_warn "MCP discovery: curl is not installed, so the discovery addresses were not probed."
    return
  fi
  for path in /.well-known/oauth-protected-resource/api/mcp /.well-known/oauth-protected-resource /.well-known/oauth-authorization-server; do
    metadata="$(curl -sS --max-time 8 "${DOCTOR_PROBE_OPTIONS[@]}" "$DOCTOR_PROBE_BASE$path" 2>/dev/null || true)"
    if [[ "$metadata" != *"\"authorization_servers\""* && "$metadata" != *"\"issuer\""* ]]; then
      check_fail "MCP discovery: $path does not reach the api through the bundled proxy, so assistants cannot find how to sign in. Check that the proxy routes this exact path to the api (deploy/Caddyfile), then run jalon logs proxy."
      return
    fi
  done
  check_ok "MCP discovery: the three discovery addresses reach the api through the bundled proxy."
}

doctor_attachments() {
  local report rows missing differing
  [ "$DOCTOR_DB_UP" -eq 1 ] || return 0
  report="$(attachment_manifest_report quick 2>/dev/null)" || report=""
  if [ -z "$report" ]; then
    check_warn "Attachments: the files could not be compared with the database (is the attachments volume there?)."
    return
  fi
  read -r rows missing differing <<<"$report"
  if [ "$missing" -eq 0 ] && [ "$differing" -eq 0 ]; then
    check_ok "Attachments: all $rows files named by the database are on the volume with the recorded size."
  else
    check_fail "Attachments: of $rows files named by the database, $missing are missing and $differing have another size. Restore the attachments volume from a backup."
  fi
}

doctor_valkey() {
  local info
  if ! container_running valkey; then
    check_fail "Valkey: not running. Run jalon start."
    return
  fi
  info="$(compose exec -T valkey valkey-cli info persistence 2>/dev/null | tr -d '\r' || true)"
  if ! printf '%s\n' "$info" | grep -q '^aof_enabled:1$'; then
    check_warn "Valkey: the append-only file is off, so every restart signs everybody out. Restore '--appendonly yes' in the valkey command of compose.yaml."
  elif ! printf '%s\n' "$info" | grep -q '^aof_last_write_status:ok$'; then
    check_fail "Valkey: it cannot write its append-only file (disk full or read-only volume). Free space, then jalon restart."
  else
    check_ok "Valkey: the append-only file is on and its last write succeeded."
  fi
}

doctor_mail() {
  if [ -n "$(env_get SMTP_URL)" ]; then
    check_ok "Mail: SMTP_URL is set. jalon admin-reset <address> reports whether the mail server accepted the message."
  else
    check_warn "Mail: SMTP_URL is empty. Unless a mail server is set in Administration > Paramètres de l'instance, no mail is sent and invitation links are only shown to the person who creates them."
  fi
}

# Where this machine reaches the bundled proxy: a base address and the curl options that route it to the site.
DOCTOR_PROBE_BASE=""
DOCTOR_PROBE_OPTIONS=()
DOCTOR_EXPECTED_ORIGIN=""

doctor_probe_target() {
  local site origin host http_port https_port
  site="$(env_get JALON_SITE_ADDRESS)"
  origin="$(env_get APP_ORIGIN)"
  host="$(env_get JALON_HOST)"
  http_port="$(env_get JALON_HTTP_PORT)"
  https_port="$(env_get JALON_HTTPS_PORT)"
  http_port="${http_port:-80}"
  https_port="${https_port:-443}"

  if [[ "$site" != :* ]]; then
    DOCTOR_EXPECTED_ORIGIN="https://$site"
    [ "$https_port" = "443" ] || DOCTOR_EXPECTED_ORIGIN="$DOCTOR_EXPECTED_ORIGIN:$https_port"
    DOCTOR_PROBE_OPTIONS=(--resolve "$site:$https_port:127.0.0.1")
    DOCTOR_PROBE_BASE="https://$site:$https_port"
  elif [[ "$origin" == https://* ]]; then
    DOCTOR_EXPECTED_ORIGIN="https://$host"
    DOCTOR_PROBE_OPTIONS=(-H "Host: $host")
    DOCTOR_PROBE_BASE="http://127.0.0.1:$http_port"
  else
    DOCTOR_EXPECTED_ORIGIN="http://$host"
    [ "$http_port" = "80" ] || DOCTOR_EXPECTED_ORIGIN="$DOCTOR_EXPECTED_ORIGIN:$http_port"
    DOCTOR_PROBE_OPTIONS=(-H "Host: $host")
    DOCTOR_PROBE_BASE="http://127.0.0.1:$http_port"
  fi
}

# APP_ORIGIN against the proxy settings, then a request to the bundled proxy from this machine.
doctor_origin() {
  local site origin expected code
  site="$(env_get JALON_SITE_ADDRESS)"
  origin="$(env_get APP_ORIGIN)"
  expected="$DOCTOR_EXPECTED_ORIGIN"
  if [ "$origin" = "$expected" ]; then
    check_ok "Origin: APP_ORIGIN ($origin) matches the proxy settings."
  else
    check_fail "Origin: APP_ORIGIN is '$origin' but the proxy settings point to '$expected'. Browsers whose Origin differs are refused on every change. Fix APP_ORIGIN in .env and run jalon restart."
  fi
  if [ "$site" = ":80" ] && [[ "$origin" == https://* ]] && [ "$(env_get TRUSTED_PROXY_HOPS)" -lt 2 ] 2>/dev/null; then
    check_warn "Proxy: the site is served over HTTPS by a proxy in front, but TRUSTED_PROXY_HOPS is below 2: client addresses and rate limits will be wrong. Set TRUSTED_PROXY_HOPS=2 and run jalon restart."
  fi

  if ! command -v curl >/dev/null 2>&1; then
    check_warn "Proxy: curl is not installed, so the bundled proxy was not probed."
    return
  fi
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 8 "${DOCTOR_PROBE_OPTIONS[@]}" "$DOCTOR_PROBE_BASE/api/auth/methods" 2>&1 || true)"
  if [ "$code" = "200" ]; then
    check_ok "Proxy: a request for /api/auth/methods through the bundled proxy reached the api (200)."
  else
    check_fail "Proxy: a request through the bundled proxy failed ($code). Run jalon logs proxy; for a public host name check that ports 80 and 443 reach this machine."
  fi
}

# Certificate served by the bundled proxy; only when it terminates TLS itself.
doctor_tls() {
  local site https_port end epoch days
  site="$(env_get JALON_SITE_ADDRESS)"
  if [[ "$site" == :* ]]; then
    check_ok "TLS: not applicable, the bundled proxy serves plain HTTP (TLS belongs to the proxy in front, if any)."
    return
  fi
  if ! command -v openssl >/dev/null 2>&1; then
    check_warn "TLS: openssl is not installed, so the certificate was not read."
    return
  fi
  https_port="$(env_get JALON_HTTPS_PORT)"
  end="$(printf '' | openssl s_client -connect "127.0.0.1:${https_port:-443}" -servername "$site" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | sed 's/^notAfter=//' || true)"
  if [ -z "$end" ]; then
    check_fail "TLS: the proxy presents no certificate for $site. Run jalon logs proxy: it needs the host name to resolve here and ports 80 and 443 reachable from the internet."
    return
  fi
  epoch="$(date -d "$end" +%s 2>/dev/null || true)"
  [ -n "$epoch" ] || {
    check_warn "TLS: the certificate expiry '$end' could not be read."
    return
  }
  days=$(((epoch - $(date +%s)) / 86400))
  if [ "$days" -lt 0 ]; then
    check_fail "TLS: the certificate for $site expired on $end. Run jalon logs proxy to see why renewal fails."
  elif [ "$days" -lt 14 ]; then
    check_warn "TLS: the certificate for $site expires in $days days ($end) and was not renewed yet. Run jalon logs proxy."
  else
    check_ok "TLS: the certificate for $site is valid for $days more days (renewed automatically)."
  fi
}

# Free space where Docker keeps its volumes and where the backups go.
doctor_disk() {
  local path label avail_kb used_pct mount seen=""
  for label in "Docker data" "Backups"; do
    case "$label" in
      "Docker data") path="$(docker info -f '{{.DockerRootDir}}' 2>/dev/null || true)" ;;
      *) path="$DIR" ;;
    esac
    [ -n "$path" ] && [ -e "$path" ] || path="$DIR"
    read -r avail_kb used_pct mount < <(df -Pk "$path" | awk 'NR == 2 { print $4, $5, $6 }')
    case " $seen " in *" $mount "*) continue ;; esac
    seen="$seen $mount"
    used_pct="${used_pct%\%}"
    if [ "$avail_kb" -lt 1048576 ] || [ "$used_pct" -ge 95 ]; then
      check_fail "Disk ($label, $mount): $((avail_kb / 1048576)) GiB free, ${used_pct}% used. Free space now: the database and backups stop working when it is full."
    elif [ "$avail_kb" -lt 5242880 ] || [ "$used_pct" -ge 85 ]; then
      check_warn "Disk ($label, $mount): $((avail_kb / 1048576)) GiB free, ${used_pct}% used. Free space or add disk: backups are kept on this disk too."
    else
      check_ok "Disk ($label, $mount): $((avail_kb / 1048576)) GiB free, ${used_pct}% used."
    fi
  done
}

# Sizes of what grows, for planning; informational.
doctor_sizes() {
  local database="" attachments="" backups path
  if [ "$DOCTOR_DB_UP" -eq 1 ]; then
    database="$(compose exec -T postgres psql -U jalon -d jalon -At -c "SELECT pg_size_pretty(pg_database_size('jalon'))" 2>/dev/null || true)"
  fi
  if [ "$DOCTOR_API_UP" -eq 1 ]; then
    path="$(env_get JALON_ATTACHMENTS_PATH)"
    attachments="$(compose exec -T api du -sh "${path:-/var/lib/jalon/attachments}" 2>/dev/null | cut -f1 || true)"
  fi
  backups="$(du -sh "$DIR/backups" 2>/dev/null | cut -f1 || true)"
  check_ok "Size: database ${database:-unknown}, attachments ${attachments:-unknown}, backups ${backups:-none}."
}

doctor_backup() {
  local latest stamp epoch age_hours
  latest="$(find "$DIR/backups" -maxdepth 1 -type d -name '????????T??????Z*' 2>/dev/null | sort | tail -n 1 | xargs -r basename 2>/dev/null || true)"
  if [ -z "$latest" ]; then
    check_warn "Backup: none yet. Run jalon backup, and schedule it (see docs/operations.md)."
    return
  fi
  stamp="${latest:0:16}"
  epoch="$(date -u -d "${stamp:0:4}-${stamp:4:2}-${stamp:6:2} ${stamp:9:2}:${stamp:11:2}:${stamp:13:2}" +%s 2>/dev/null || true)"
  [ -n "$epoch" ] || {
    check_warn "Backup: the age of $latest could not be read."
    return
  }
  age_hours=$((($(date +%s) - epoch) / 3600))
  if [ "$age_hours" -gt "$BACKUP_MAX_AGE_HOURS" ]; then
    check_warn "Backup: the last one ($latest) is $((age_hours / 24)) days old. Run jalon backup, and schedule it (see docs/operations.md)."
  else
    check_ok "Backup: the last one ($latest) is $age_hours hours old. Copy backups off this machine, and check one with jalon backup verify."
  fi
}

doctor_env_mode() {
  local mode
  mode="$(stat -c '%a' "$ENV_FILE" 2>/dev/null || true)"
  if [ -n "$mode" ] && [ "$mode" != "600" ]; then
    check_warn "Secrets file: $ENV_FILE has mode $mode. Run chmod 600 $ENV_FILE: it holds the database password and the encryption key."
  else
    check_ok "Secrets file: $ENV_FILE is private (mode 600)."
  fi
}

cmd_doctor() {
  [ "$#" -eq 0 ] || die "Usage: jalon doctor"
  info "Jalon doctor, installation in $DIR"
  doctor_services
  doctor_versions
  doctor_health
  doctor_migrations
  doctor_secrets
  doctor_maintenance
  doctor_outbox
  doctor_attachments
  doctor_valkey
  doctor_mail
  doctor_monitoring
  doctor_probe_target
  doctor_mcp
  doctor_origin
  doctor_tls
  doctor_disk
  doctor_sizes
  doctor_backup
  doctor_env_mode
  check_summary
  [ "$CHECK_FAIL" -eq 0 ] || exit 1
}
