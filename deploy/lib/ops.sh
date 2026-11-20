# shellcheck shell=bash
# shellcheck disable=SC2154
# Operations commands of the jalon script: monitoring address, key rotation, maintenance jobs, importers. Sourced by
# the jalon script. Needs common.sh and doctor.sh (container_running).

# jalon monitoring-url: the address of the monitoring endpoint and a curl line that calls it.
cmd_monitoring_url() {
  [ "$#" -eq 0 ] || die "Usage: jalon monitoring-url"
  local token origin
  token="$(env_get MONITORING_TOKEN)"
  origin="$(env_get APP_ORIGIN)"
  [ -n "$origin" ] || die "APP_ORIGIN is not set in $ENV_FILE."
  if [ -z "$token" ]; then
    info "Monitoring is off: MONITORING_TOKEN is empty in $ENV_FILE, so the endpoint answers 404 to everybody."
    info "Turn it on: put a long random value on that line (openssl rand -hex 32), then run jalon restart."
    return 0
  fi
  info "Address  $origin/api/monitoring/health"
  info "Token    the value of MONITORING_TOKEN in $ENV_FILE, sent as a bearer token"
  info ""
  info "Check it from any machine (prints the JSON answer; the exit status is 0 for ok or degraded, non-zero for down):"
  info "  curl -fsS -H 'Authorization: Bearer $token' $origin/api/monitoring/health"
  info ""
  info "This line holds the token: do not paste it where others read it."
}

# jalon secrets-rotate [--check]: re-seals every stored secret with the current APP_ENCRYPTION_KEY.
cmd_secrets_rotate() {
  container_running api || die "The api is not running. Run jalon start."
  compose exec -T api node dist/cli.js secrets:rotate "$@"
}

# jalon maintenance [job]: runs the scheduled maintenance jobs now (all of them, or the one named).
cmd_maintenance() {
  container_running api || die "The api is not running. Run jalon start."
  compose exec -T api node dist/cli.js maintenance:run "$@"
}

# import_stage_file LOCAL REMOTE: copies a local file into the api container's /tmp (a tmpfs: the root file system is
# read-only, so `docker compose cp` cannot be used), readable by its owner only.
import_stage_file() {
  [ -f "$1" ] || die "$1 is not a file."
  compose exec -T api sh -c 'umask 077 && cat > "$1"' sh "$2" <"$1" || die "Cannot copy $1 into the api container."
}

# cmd_import jira|confluence [--] FLAGS...: runs an importer inside the api container with the importer's own flags.
#   --mapping FILE           streamed into the container for the run
#   --mapping-template FILE  written in the container, then streamed back to FILE
#   --token-file FILE        the token is read here and handed to the importer through its environment: it is never
#                            written to a file in the container, and not passed on a command line
# Without --apply the importer is told --yes-production, which a production api requires even for a dry run; with
# --apply it must be given explicitly. The temporary directory of the container is removed when the run ends.
cmd_import() {
  local product="${1:-}" command remote rc=0 apply=0 token_file="" mapping="" template="" arg
  case "$product" in
    jira) command="import:jira" ;;
    confluence) command="import:confluence" ;;
    *) die "Usage: jalon import jira|confluence [--] <importer flags>" ;;
  esac
  shift
  [ "${1:-}" != "--" ] || shift
  container_running api || die "The api is not running. Run jalon start."

  remote="/tmp/jalon-import-$$"
  local -a flags=()
  while [ "$#" -gt 0 ]; do
    arg="$1"
    case "$arg" in
      --mapping | --mapping-template | --token-file)
        [ "$#" -ge 2 ] || die "Option $arg needs a value."
        case "$arg" in
          --mapping) mapping="$2"; flags+=(--mapping "$remote/mapping.json") ;;
          --mapping-template) template="$2"; flags+=(--mapping-template "$remote/template.json") ;;
          --token-file) token_file="$2" ;;
        esac
        shift 2
        ;;
      --mapping=* | --mapping-template=* | --token-file=*)
        set -- "${arg%%=*}" "${arg#*=}" "${@:2}"
        ;;
      --apply)
        apply=1
        flags+=("$arg")
        shift
        ;;
      *)
        flags+=("$arg")
        shift
        ;;
    esac
  done

  if [ -n "$token_file" ]; then
    [ -f "$token_file" ] || die "The token file $token_file does not exist."
    local token
    token="$(tr -d '\r\n' <"$token_file")"
    [ -n "$token" ] || die "The token file $token_file is empty."
    if [ "$product" = "jira" ]; then
      export JIRA_API_TOKEN="$token"
    else
      export CONFLUENCE_API_TOKEN="$token"
    fi
  fi
  [ "$apply" -eq 1 ] || flags+=(--yes-production)

  # shellcheck disable=SC2064
  trap "compose exec -T api rm -rf '$remote' >/dev/null 2>&1 || true" EXIT
  compose exec -T api sh -c 'umask 077 && mkdir -p "$1"' sh "$remote" || die "Cannot create a temporary directory in the api container."
  [ -z "$mapping" ] || import_stage_file "$mapping" "$remote/mapping.json"

  compose exec -T -e JIRA_API_TOKEN -e CONFLUENCE_API_TOKEN api node dist/cli.js "$command" "${flags[@]}" || rc=$?

  if [ -n "$template" ]; then
    if (umask 077 && compose exec -T api sh -c 'test -f "$1" && cat "$1"' sh "$remote/template.json" >"$template.partial") 2>/dev/null; then
      mv "$template.partial" "$template"
      info "Mapping template written to $template."
    else
      rm -f "$template.partial"
    fi
  fi
  return "$rc"
}
