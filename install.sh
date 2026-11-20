#!/usr/bin/env bash
# Jalon installer: installs the stack into one directory, generates every secret locally, starts it and prints the
# address of the first-run screen, where the instance is configured in the browser. Safe to re-run: an existing .env
# is never touched.
#
#   ./install.sh                      pull and verify the release images, then install
#   ./install.sh --from-source        build the images from this checkout, then install
#   ./install.sh --help               list every option
#
# Docs: docs/install.md. Repository: https://github.com/Goose254/jalon
set -euo pipefail

REPOSITORY="Goose254/jalon"
IMAGE_REGISTRY="ghcr.io/goose254"
OIDC_ISSUER_GITHUB="https://token.actions.githubusercontent.com"
DEFAULT_DIR="/opt/jalon"
DEFAULT_PROJECT="jalon"
STACK_FILES=(compose.yaml Caddyfile jalon env.example)

# -- Output --

info() { printf '%s\n' "$*"; }
warn() { printf 'Warning: %s\n' "$*" >&2; }
die() {
  printf 'Error: %s\n' "$*" >&2
  exit 1
}

usage() {
  cat <<'EOF'
Usage: install.sh [options]

Installs Jalon with Docker Compose into one directory.

Options:
  --dir DIR             Installation directory (default /opt/jalon).
  --host NAME           Host name users will open (jalon.example.com, localhost or an IP address).
  --admin-email EMAIL   Unattended installs: create the first administrator's invitation here instead of the
                        first-run screen, and print its link.
  --http-port PORT      Host port for HTTP (default 80).
  --https-port PORT     Host port for HTTPS (default 443).
  --bind ADDRESS        Address the ports are bound to (default 0.0.0.0).
  --http                Serve plain HTTP for a host name (trial installs). Implied for localhost and IP addresses.
  --behind-proxy        Another proxy terminates TLS in front of this stack: serve plain HTTP, trust that proxy.
  --trusted-proxy CIDR  With --behind-proxy: address of that proxy as the stack sees it (default private_ranges).
  --project-name NAME   Docker Compose project name (default jalon).
  --from-source         Build the images from this checkout instead of pulling the verified release images.
  --version VERSION     Release to install (default: the latest release).
  --yes                 Never ask: take every answer from the options. Needs --host.
  -h, --help            Show this help.

Three ways to serve the site, all from these options:
  public host name      HTTPS with automatic certificates (ports 80 and 443 must reach this machine).
  localhost or address  Plain HTTP, no certificate: for a trial, not for real data.
  --behind-proxy        Plain HTTP; TLS is handled by the proxy in front.
EOF
}

# -- Arguments --

DIR=""
HOST=""
ADMIN_EMAIL=""
HTTP_PORT="80"
HTTPS_PORT="443"
BIND_ADDRESS="0.0.0.0"
FORCE_HTTP=0
BEHIND_PROXY=0
TRUSTED_PROXY=""
PROJECT="$DEFAULT_PROJECT"
FROM_SOURCE=0
VERSION=""
ASSUME_YES=0

need_value() {
  [ "$#" -ge 2 ] && [ -n "$2" ] || die "Option $1 needs a value."
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --dir) need_value "$@"; DIR="$2"; shift 2 ;;
    --host) need_value "$@"; HOST="$2"; shift 2 ;;
    --admin-email) need_value "$@"; ADMIN_EMAIL="$2"; shift 2 ;;
    --http-port) need_value "$@"; HTTP_PORT="$2"; shift 2 ;;
    --https-port) need_value "$@"; HTTPS_PORT="$2"; shift 2 ;;
    --bind) need_value "$@"; BIND_ADDRESS="$2"; shift 2 ;;
    --http) FORCE_HTTP=1; shift ;;
    --behind-proxy) BEHIND_PROXY=1; shift ;;
    --trusted-proxy) need_value "$@"; TRUSTED_PROXY="$2"; shift 2 ;;
    --project-name) need_value "$@"; PROJECT="$2"; shift 2 ;;
    --from-source) FROM_SOURCE=1; shift ;;
    --version) need_value "$@"; VERSION="$2"; shift 2 ;;
    --yes | -y) ASSUME_YES=1; shift ;;
    -h | --help) usage; exit 0 ;;
    *) die "Unknown option: $1 (see --help)." ;;
  esac
done

# -- Prompts --

# Prompts read from the terminal even when the script itself is piped into bash.
PROMPT_FD=""
if [ "$ASSUME_YES" -eq 0 ]; then
  if [ -t 0 ]; then
    PROMPT_FD="/dev/stdin"
  elif (: </dev/tty) 2>/dev/null; then
    PROMPT_FD="/dev/tty"
  else
    die "No terminal to ask questions on. Pass --yes with --host to run without prompts."
  fi
fi

# ask VARIABLE "Question" [default]: keeps the value already set by an option.
ask() {
  local name="$1" question="$2" default="${3:-}" answer=""
  if [ -n "${!name}" ]; then
    return 0
  fi
  if [ "$ASSUME_YES" -eq 1 ]; then
    if [ -n "$default" ]; then
      printf -v "$name" '%s' "$default"
      return 0
    fi
    die "--yes needs the option for: $question"
  fi
  if [ -n "$default" ]; then
    read -r -p "$question [$default]: " answer <"$PROMPT_FD" || die "No answer given."
    answer="${answer:-$default}"
  else
    read -r -p "$question: " answer <"$PROMPT_FD" || die "No answer given."
  fi
  [ -n "$answer" ] || die "An answer is required: $question"
  printf -v "$name" '%s' "$answer"
}

# -- Validation helpers --

is_port() { [[ "$1" =~ ^[0-9]+$ ]] && [ "$1" -ge 1 ] && [ "$1" -le 65535 ]; }
is_ipv4() { [[ "$1" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]]; }
is_hostname() { [[ "$1" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]]; }
is_email() { [[ "$1" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]]; }
is_local_host() { [ "$1" = "localhost" ] || [[ "$1" == *.localhost ]] || is_ipv4 "$1"; }

port_in_use() { (: </dev/tcp/127.0.0.1/"$1") 2>/dev/null; }

# -- Locations --

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_ROOT=""
if [ -f "$SCRIPT_DIR/deploy/compose.yaml" ] && [ -f "$SCRIPT_DIR/package.json" ]; then
  SOURCE_ROOT="$SCRIPT_DIR"
fi

checkout_version() {
  sed -n 's/^  "version": "\([^"]*\)",$/\1/p' "$SOURCE_ROOT/package.json" | head -n 1
}

# -- Prerequisites --

command -v docker >/dev/null 2>&1 || die "Docker is not installed. See https://docs.docker.com/engine/install/."
docker compose version >/dev/null 2>&1 || die "The Docker Compose plugin is missing. See https://docs.docker.com/compose/install/linux/."
docker info >/dev/null 2>&1 || die "Cannot talk to the Docker daemon. Is it running, and is your user allowed to use it?"
for tool in head od base64 tr sed grep df; do
  command -v "$tool" >/dev/null 2>&1 || die "Required tool not found: $tool."
done
[ -r /dev/urandom ] || die "/dev/urandom is not readable."

if [ "$FROM_SOURCE" -eq 1 ]; then
  [ -n "$SOURCE_ROOT" ] || die "--from-source must run from a checkout of the repository (deploy/ and package.json next to install.sh)."
else
  command -v curl >/dev/null 2>&1 || die "curl is required to download the release."
  command -v tar >/dev/null 2>&1 || die "tar is required to unpack the release."
fi

# -- Answers --

ask DIR "Installation directory" "$DEFAULT_DIR"
DIR="${DIR%/}"
[ -n "$DIR" ] || die "The installation directory cannot be the filesystem root."
[[ "$DIR" == /* ]] || DIR="$PWD/$DIR"
ENV_FILE="$DIR/.env"

# env_get KEY: value of KEY in the existing .env, without surrounding quotes.
env_get() {
  local line
  line="$(grep -E "^$1=" "$ENV_FILE" 2>/dev/null | head -n 1 || true)"
  line="${line#*=}"
  line="${line#\"}"
  printf '%s' "${line%\"}"
}

EXISTING=0
KIND=""
REQUESTED_VERSION=""
if [ -f "$ENV_FILE" ]; then
  EXISTING=1
fi

if [ "$EXISTING" -eq 1 ]; then
  info "Existing installation found in $DIR: $ENV_FILE is kept untouched and no secret is regenerated."
  PROJECT="$(env_get COMPOSE_PROJECT_NAME)"
  PROJECT="${PROJECT:-$DEFAULT_PROJECT}"
  REQUESTED_VERSION="$VERSION"
  VERSION="$(env_get JALON_VERSION)"
  [ -n "$VERSION" ] || die "$ENV_FILE has no JALON_VERSION."
  KIND="$(env_get JALON_INSTALL_KIND)"
  [ -n "$KIND" ] || die "$ENV_FILE has no JALON_INSTALL_KIND: it was written by an older installer."
  if [ "$KIND" = "source" ] && [ "$FROM_SOURCE" -eq 0 ]; then
    die "This installation was made from source: run the installer with --from-source from a checkout."
  fi
  if [ "$KIND" = "release" ] && [ "$FROM_SOURCE" -eq 1 ]; then
    die "This installation was made from a release: run the installer without --from-source."
  fi
  HOST="$(env_get JALON_HOST)"
  HTTP_PORT="$(env_get JALON_HTTP_PORT)"
  HTTPS_PORT="$(env_get JALON_HTTPS_PORT)"
  if [ "$FROM_SOURCE" -eq 1 ] && [ "$(checkout_version)" != "$VERSION" ]; then
    die "This checkout is version $(checkout_version) but the installation runs $VERSION. The installer only repairs an installation at its own version: run $DIR/jalon update --from-source <checkout> to change version."
  fi
  if [ -n "$REQUESTED_VERSION" ] && [ "${REQUESTED_VERSION#v}" != "$VERSION" ]; then
    die "Version $REQUESTED_VERSION was requested but the installation runs $VERSION. The installer only repairs an installation at its own version: run $DIR/jalon update $REQUESTED_VERSION to change version."
  fi
else
  ask HOST "Host name users will open (for example jalon.example.com, or localhost for a trial)"
  is_hostname "$HOST" || die "Invalid host name: $HOST"
  [ -z "$ADMIN_EMAIL" ] || is_email "$ADMIN_EMAIL" || die "Invalid email address: $ADMIN_EMAIL"
  is_port "$HTTP_PORT" || die "Invalid HTTP port: $HTTP_PORT"
  is_port "$HTTPS_PORT" || die "Invalid HTTPS port: $HTTPS_PORT"
  [ "$HTTP_PORT" != "$HTTPS_PORT" ] || die "The HTTP and HTTPS ports must differ."
  [[ "$PROJECT" =~ ^[a-z0-9][a-z0-9_-]*$ ]] || die "Invalid project name: $PROJECT (lowercase letters, digits, - and _)."
  [ -z "$TRUSTED_PROXY" ] || [ "$BEHIND_PROXY" -eq 1 ] || die "--trusted-proxy only applies with --behind-proxy."
  [ "$BEHIND_PROXY" -eq 0 ] || [ "$FORCE_HTTP" -eq 0 ] || die "--http and --behind-proxy exclude each other."
fi

# -- Version --

if [ "$FROM_SOURCE" -eq 1 ]; then
  CHECKOUT_VERSION="$(checkout_version)"
  [ -n "$CHECKOUT_VERSION" ] || die "Cannot read the version from $SOURCE_ROOT/package.json."
  if [ "$EXISTING" -eq 0 ]; then
    [ -z "$VERSION" ] || [ "$VERSION" = "$CHECKOUT_VERSION" ] || die "--from-source installs the checkout's version ($CHECKOUT_VERSION), not $VERSION."
    VERSION="$CHECKOUT_VERSION"
  fi
elif [ -z "$VERSION" ]; then
  # The latest release is the target of this redirect.
  latest_url="$(curl -fsSI -o /dev/null -w '%{redirect_url}' "https://github.com/$REPOSITORY/releases/latest" || true)"
  VERSION="${latest_url##*/v}"
  [[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+([-.][0-9A-Za-z.]+)?$ ]] \
    || die "No release of $REPOSITORY could be found. No release may be published yet: use --from-source from a checkout."
fi
VERSION="${VERSION#v}"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+([-.][0-9A-Za-z.]+)?$ ]] || die "Invalid version: $VERSION"

# -- Serving mode --

MODE=""
if [ "$EXISTING" -eq 0 ]; then
  if [ "$BEHIND_PROXY" -eq 1 ]; then
    MODE="behind-proxy"
  elif [ "$FORCE_HTTP" -eq 1 ] || is_local_host "$HOST"; then
    MODE="trial"
  else
    MODE="public"
  fi
fi

# -- Pre-flight checks --

if [ "$EXISTING" -eq 0 ]; then
  if [ -n "$(docker ps -a -q --filter "label=com.docker.compose.project=$PROJECT")" ]; then
    die "Containers of a Docker Compose project named '$PROJECT' already exist on this machine. Choose another name with --project-name."
  fi
  for port in "$HTTP_PORT" "$HTTPS_PORT"; do
    if port_in_use "$port"; then
      die "Port $port is already in use on this machine. Choose another with --http-port / --https-port."
    fi
  done
  if [ "$MODE" = "public" ] && { [ "$HTTP_PORT" != "80" ] || [ "$HTTPS_PORT" != "443" ]; }; then
    warn "Automatic certificates need the internet to reach this machine on ports 80 and 443. Ports $HTTP_PORT and $HTTPS_PORT only work behind a forward from those ports."
  fi
fi

mkdir -p "$DIR" 2>/dev/null || die "Cannot create $DIR. Choose another directory with --dir, or run with the rights to create it."
[ -w "$DIR" ] || die "$DIR is not writable. Choose another directory with --dir, or run with the rights to write to it."
needed_mb=1500
[ "$FROM_SOURCE" -eq 0 ] || needed_mb=4000
free_mb="$(df -Pm "$DIR" | awk 'NR == 2 { print $4 }')"
if [ -n "$free_mb" ] && [ "$free_mb" -lt "$needed_mb" ]; then
  die "Only ${free_mb} MB free in $DIR; at least ${needed_mb} MB are needed."
fi

# -- Confirmation --

if [ "$EXISTING" -eq 0 ] && [ "$ASSUME_YES" -eq 0 ]; then
  info ""
  info "About to install Jalon $VERSION"
  info "  directory   $DIR"
  info "  host        $HOST ($MODE)"
  info "  ports       $HTTP_PORT (HTTP), $HTTPS_PORT (HTTPS)"
  info "  images      $([ "$FROM_SOURCE" -eq 1 ] && echo 'built from this checkout' || echo "pulled from $IMAGE_REGISTRY and verified")"
  read -r -p "Continue? [Y/n]: " confirm <"$PROMPT_FD" || die "No answer given."
  case "$confirm" in
    "" | y | Y | yes | YES) ;;
    *) die "Cancelled." ;;
  esac
fi

# -- Scratch space --

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# -- Stack files --

RELEASE_IDENTITY="https://github.com/$REPOSITORY/.github/workflows/release.yml@refs/tags/v$VERSION"
API_IMAGE=""
WEB_IMAGE=""

# The stack files and the lib/ directory of the control script, staged in $WORK/stack.
install_stack_files_from_source() {
  local file
  mkdir -p "$WORK/stack"
  for file in "${STACK_FILES[@]}"; do
    cp "$SOURCE_ROOT/deploy/$file" "$WORK/stack/$file"
  done
  if [ -d "$SOURCE_ROOT/deploy/lib" ]; then
    cp -R "$SOURCE_ROOT/deploy/lib" "$WORK/stack/lib"
  fi
  API_IMAGE="jalon-api:$VERSION"
  WEB_IMAGE="jalon-web:$VERSION"
}

# json_get FILE KEY: the string value of KEY in a small JSON file.
json_get() {
  tr -d '\n' <"$1" | sed -n "s/.*\"$2\"[[:space:]]*:[[:space:]]*\"\\([^\"]*\\)\".*/\\1/p"
}

# Downloads the release bundle, checks its signature against the identity of the release workflow, and reads the
# image digests from release.json.
install_stack_files_from_release() {
  command -v cosign >/dev/null 2>&1 \
    || die "cosign is required to verify the release and was not found. Install it from https://docs.sigstore.dev/cosign/system_config/installation/ and run this script again. Nothing was installed."
  local base="https://github.com/$REPOSITORY/releases/download/v$VERSION"
  local bundle="jalon-$VERSION.tar.gz" file
  info "Downloading release $VERSION..."
  curl -fsSL -o "$WORK/$bundle" "$base/$bundle" \
    || die "Cannot download $base/$bundle. Release $VERSION does not exist or is unreachable. Use --from-source to build from a checkout. Nothing was installed."
  curl -fsSL -o "$WORK/$bundle.sigstore.json" "$base/$bundle.sigstore.json" \
    || die "Cannot download the signature of release $VERSION. Nothing was installed."
  info "Verifying the signature of the release bundle..."
  cosign verify-blob \
    --bundle "$WORK/$bundle.sigstore.json" \
    --certificate-identity "$RELEASE_IDENTITY" \
    --certificate-oidc-issuer "$OIDC_ISSUER_GITHUB" \
    "$WORK/$bundle" >/dev/null 2>&1 \
    || die "The signature of the release bundle did not verify. Nothing was installed."
  mkdir -p "$WORK/stack"
  tar -xzf "$WORK/$bundle" -C "$WORK/stack" || die "The release bundle could not be unpacked. Nothing was installed."
  for file in "${STACK_FILES[@]}" release.json; do
    [ -f "$WORK/stack/$file" ] || die "The release bundle does not contain $file. Nothing was installed."
  done
  [ "$(json_get "$WORK/stack/release.json" version)" = "$VERSION" ] \
    || die "release.json names another version than $VERSION. Nothing was installed."
  API_IMAGE="$(json_get "$WORK/stack/release.json" api)"
  WEB_IMAGE="$(json_get "$WORK/stack/release.json" web)"
  [[ "$API_IMAGE" =~ ^$IMAGE_REGISTRY/jalon-api@sha256:[0-9a-f]{64}$ ]] \
    && [[ "$WEB_IMAGE" =~ ^$IMAGE_REGISTRY/jalon-web@sha256:[0-9a-f]{64}$ ]] \
    || die "release.json does not name the expected images. Nothing was installed."
}

if [ "$FROM_SOURCE" -eq 1 ]; then
  install_stack_files_from_source
else
  install_stack_files_from_release
fi

# -- Images --

image_present() { docker image inspect "$1" >/dev/null 2>&1; }

build_images_from_source() {
  local name
  for name in api web; do
    info "Building jalon-$name:$VERSION from the checkout..."
    docker build -f "$SOURCE_ROOT/docker/$name/Dockerfile" -t "jalon-$name:$VERSION" "$SOURCE_ROOT"
  done
}

# Verifies the signature of an image digest, then pulls it. Nothing is pulled when verification fails.
pull_and_verify() {
  info "Verifying $1..."
  cosign verify \
    --certificate-identity "$RELEASE_IDENTITY" \
    --certificate-oidc-issuer "$OIDC_ISSUER_GITHUB" \
    "$1" >/dev/null 2>&1 \
    || die "The signature of $1 did not verify. Nothing was pulled and nothing was started."
  info "Pulling $1..."
  docker pull -q "$1" >/dev/null || die "Cannot pull $1."
}

if [ "$FROM_SOURCE" -eq 1 ]; then
  if [ "$EXISTING" -eq 0 ] || ! image_present "$API_IMAGE" || ! image_present "$WEB_IMAGE"; then
    build_images_from_source
  fi
else
  if [ "$EXISTING" -eq 0 ] || ! image_present "$API_IMAGE" || ! image_present "$WEB_IMAGE"; then
    pull_and_verify "$API_IMAGE"
    pull_and_verify "$WEB_IMAGE"
  fi
fi

# -- Secrets and configuration --

random_hex() { head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n'; }
random_base64() { head -c 32 /dev/urandom | base64 | tr -d '\n'; }

write_env() {
  local site="" origin="" node_env="production" cookie="__Host-jalon_sid" pending="__Host-jalon_pending"
  local secure="true" hops="1" proxies="" kind="release"
  [ "$FROM_SOURCE" -eq 0 ] || kind="source"
  case "$MODE" in
    public)
      site="$HOST"
      origin="https://$HOST"
      [ "$HTTPS_PORT" = "443" ] || origin="$origin:$HTTPS_PORT"
      ;;
    trial)
      # Production refuses cookies without the Secure flag, which a browser drops on plain HTTP.
      site=":80"
      origin="http://$HOST"
      [ "$HTTP_PORT" = "80" ] || origin="$origin:$HTTP_PORT"
      node_env="development"
      cookie="jalon_sid"
      pending="jalon_pending"
      secure="false"
      ;;
    behind-proxy)
      site=":80"
      origin="https://$HOST"
      # The proxy in front adds one address to X-Forwarded-For and the bundled proxy adds another.
      hops="2"
      proxies="${TRUSTED_PROXY:-private_ranges}"
      ;;
  esac

  local postgres_password app_key monitoring_token
  postgres_password="$(random_hex)"
  app_key="$(random_base64)"
  monitoring_token="$(random_hex)"

  local tmp="$DIR/.env.new"
  (
    umask 077
    {
      printf '# Jalon configuration written by install.sh. Reference: docs/configuration.md.\n'
      printf '# Keep this file private and back it up with the data.\n\n'
      printf 'COMPOSE_PROJECT_NAME=%s\n' "$PROJECT"
      printf 'JALON_VERSION=%s\n' "$VERSION"
      printf 'JALON_INSTALL_KIND=%s\n' "$kind"
      printf 'JALON_API_IMAGE=%s\n' "$API_IMAGE"
      printf 'JALON_WEB_IMAGE=%s\n\n' "$WEB_IMAGE"
      printf 'JALON_HOST=%s\n' "$HOST"
      printf 'JALON_SITE_ADDRESS=%s\n' "$site"
      printf 'JALON_HTTP_PORT=%s\n' "$HTTP_PORT"
      printf 'JALON_HTTPS_PORT=%s\n' "$HTTPS_PORT"
      printf 'JALON_BIND_ADDRESS=%s\n' "$BIND_ADDRESS"
      if [ -n "$proxies" ]; then
        printf 'JALON_TRUSTED_PROXIES=%s\n' "$proxies"
      fi
      printf '\nPOSTGRES_PASSWORD=%s\n' "$postgres_password"
      printf 'APP_ENCRYPTION_KEY=%s\n' "$app_key"
      printf 'MONITORING_TOKEN=%s\n\n' "$monitoring_token"
      printf 'JALON_NODE_ENV=%s\n' "$node_env"
      printf 'APP_ORIGIN=%s\n' "$origin"
      printf 'SESSION_COOKIE_NAME=%s\n' "$cookie"
      printf 'PENDING_COOKIE_NAME=%s\n' "$pending"
      printf 'SESSION_COOKIE_SECURE=%s\n' "$secure"
      printf 'TRUSTED_PROXY_HOPS=%s\n\n' "$hops"
      printf '# Optional settings: outgoing mail and GitLab sign-in are set in the first-run screen or in the\n'
      printf '# administration; set them here instead to lock them (see env.example).\n'
    } >"$tmp"
  )
  chmod 600 "$tmp"
  mv "$tmp" "$ENV_FILE"
}

if [ "$EXISTING" -eq 0 ]; then
  write_env
  info "Wrote $ENV_FILE (mode 600)."
fi

for file in "${STACK_FILES[@]}"; do
  install -m 644 "$WORK/stack/$file" "$DIR/$file"
done
chmod 755 "$DIR/jalon"
if [ -d "$WORK/stack/lib" ]; then
  rm -rf "${DIR:?}/lib"
  cp -R "$WORK/stack/lib" "$DIR/lib"
  chmod -R u+rwX,go+rX-w "$DIR/lib"
fi

# -- Migrations and start --

# compose.local.yaml, when present next to compose.yaml, is merged on top of it: the place for what belongs to one
# site only (an external proxy network, labels, resource limits). Updates never touch that file.
compose() {
  local files=(-f "$DIR/compose.yaml")
  [ ! -f "$DIR/compose.local.yaml" ] || files+=(-f "$DIR/compose.local.yaml")
  docker compose --project-directory "$DIR" "${files[@]}" "$@"
}

info "Applying database migrations..."
compose run --rm migrate
info "Starting Jalon..."
compose up -d --wait

# -- First run --

# With --admin-email the first administrator is invited from the command line and the first-run screen stays closed (no
# setup link is made). Without it, a one-time setup link opens the first-run screen; once the instance is set up
# (also on a re-run of an installation that is) the CLI refuses and nothing is printed.
INVITE_OUTPUT=""
SETUP_LINK=""
if [ -n "$ADMIN_EMAIL" ]; then
  is_email "$ADMIN_EMAIL" || die "Invalid email address: $ADMIN_EMAIL"
  INVITE_OUTPUT="$("$DIR/jalon" admin-invite "$ADMIN_EMAIL" 2>&1 || true)"
else
  SETUP_LINK="$("$DIR/jalon" setup-link 2>/dev/null | sed -n 's/^Lien : //p' | head -n 1 || true)"
fi
# The administration CLI prints the link on a line starting with "Lien : ".
INVITE_LINK="$(printf '%s\n' "$INVITE_OUTPUT" | sed -n 's/^Lien : //p' | head -n 1)"

# -- Summary --

ORIGIN="$(env_get APP_ORIGIN)"
info ""
info "Jalon $VERSION is running at $ORIGIN"
info ""
if [ -n "$INVITE_LINK" ]; then
  info "First administrator: open this link to choose a password and set up two-factor sign-in."
  info "  $INVITE_LINK"
elif [ -n "$INVITE_OUTPUT" ]; then
  info "First administrator: no invitation was created."
  printf '%s\n' "$INVITE_OUTPUT" | sed 's/^/  /'
elif [ -n "$SETUP_LINK" ]; then
  info "First run, valid 24 hours (jalon setup-link prints a new one): $SETUP_LINK"
fi
info ""
info "Where things are"
info "  Directory       $DIR"
info "  Configuration   $ENV_FILE (secrets, mode 600)"
info "  Backups         $DIR/backups/"
info "  Data            Docker volumes of project '$PROJECT'"
info ""
info "Manage it with $DIR/jalon"
info "  start | stop | restart | status | logs [service]"
info "  admin-invite <email> | admin-reset <email> | setup-link | backup | restore <backup> | update | version"
info "  doctor | monitoring-url | secrets-rotate | maintenance | import jira|confluence"
if [ "$MODE" = "trial" ]; then
  info ""
  info "This is a plain-HTTP trial install: do not put real data in it."
fi
