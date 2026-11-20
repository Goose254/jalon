# shellcheck shell=bash
# shellcheck disable=SC2154
# Helpers shared by the jalon commands. Sourced by the jalon script, never run on its own. DIR (the installation
# directory) and ENV_FILE are set by the caller.

info() { printf '%s\n' "$*"; }
warn() { printf 'Warning: %s\n' "$*" >&2; }
die() {
  printf 'Error: %s\n' "$*" >&2
  exit 1
}

# compose.local.yaml, when present next to compose.yaml, is merged on top of it: the place for what belongs to one
# site only (an external proxy network, labels, resource limits). Updates never touch that file.
compose() {
  local files=(-f "$DIR/compose.yaml")
  [ ! -f "$DIR/compose.local.yaml" ] || files+=(-f "$DIR/compose.local.yaml")
  docker compose --project-directory "$DIR" "${files[@]}" "$@"
}

# env_get KEY: value of KEY in .env, without surrounding quotes.
env_get() {
  local line
  line="$(grep -E "^$1=" "$ENV_FILE" | head -n 1 || true)"
  line="${line#*=}"
  line="${line#\"}"
  printf '%s' "${line%\"}"
}

# env_set KEY VALUE: replaces the line of KEY in .env (or appends it) through a private temporary file, so the
# file is never half written and stays mode 600. Only for values that are not secrets.
env_set() {
  local tmp="$ENV_FILE.new"
  (
    umask 077
    ENV_KEY="$1" ENV_VALUE="$2" awk '
      index($0, ENVIRON["ENV_KEY"] "=") == 1 { print ENVIRON["ENV_KEY"] "=" ENVIRON["ENV_VALUE"]; done = 1; next }
      { print }
      END { if (!done) print ENVIRON["ENV_KEY"] "=" ENVIRON["ENV_VALUE"] }
    ' "$ENV_FILE" >"$tmp"
  )
  chmod 600 "$tmp"
  mv "$tmp" "$ENV_FILE"
}

is_version() { [[ "$1" =~ ^[0-9]+\.[0-9]+\.[0-9]+([-.][0-9A-Za-z.]+)?$ ]]; }

# version_lt A B: true when A is strictly older than B.
version_lt() {
  [ "$1" != "$2" ] && [ "$(printf '%s\n%s\n' "$1" "$2" | sort -V | head -n 1)" = "$1" ]
}

# Seconds the stack gets to become healthy; the variable can be set in the calling shell.
WAIT_TIMEOUT="${JALON_WAIT_TIMEOUT:-180}"

# start_stack: starts every service and waits until they are healthy. Pending migrations run first, as a
# dependency of the api.
start_stack() {
  compose up -d --wait --wait-timeout "$WAIT_TIMEOUT" --remove-orphans
}

# -- Lock --

LOCK_DIR="$DIR/.lock"

# acquire_lock: one update or restore at a time. A lock left by a process that no longer exists is removed.
acquire_lock() {
  local pid
  if ! mkdir "$LOCK_DIR" 2>/dev/null; then
    pid="$(cat "$LOCK_DIR/pid" 2>/dev/null || true)"
    if [ -z "$pid" ] || kill -0 "$pid" 2>/dev/null; then
      die "Another update or restore is running${pid:+ (process $pid)}. Wait for it to finish."
    fi
    warn "Removing a lock left by a process that no longer exists ($pid)."
    rm -rf "$LOCK_DIR"
    mkdir "$LOCK_DIR" 2>/dev/null || die "Another update or restore just started."
  fi
  printf '%s\n' "$$" >"$LOCK_DIR/pid"
}

release_lock() { rm -rf "$LOCK_DIR"; }

# -- Check results --

# One line per check: OK, WARN or FAIL, then what was found and, for a problem, what to do. Used by backup verify, the
# restore drill and doctor; the counters feed check_summary.
CHECK_OK=0
CHECK_WARN=0
CHECK_FAIL=0
check_ok() {
  CHECK_OK=$((CHECK_OK + 1))
  printf 'OK    %s\n' "$*"
}
check_warn() {
  CHECK_WARN=$((CHECK_WARN + 1))
  printf 'WARN  %s\n' "$*"
}
check_fail() {
  CHECK_FAIL=$((CHECK_FAIL + 1))
  printf 'FAIL  %s\n' "$*"
}
check_summary() {
  printf '\n%d ok, %d warning(s), %d failure(s).\n' "$CHECK_OK" "$CHECK_WARN" "$CHECK_FAIL"
}
