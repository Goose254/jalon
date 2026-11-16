# Installing Jalon

Jalon runs as a Docker Compose stack: a reverse proxy (Caddy), the web application, the API, PostgreSQL and Valkey. The installer puts everything in one directory, generates every secret on your machine and prints the first administrator's invitation link.

## Requirements

- A Linux server (or any machine) with Docker Engine and the Docker Compose plugin (`docker compose version` must work), and permission to use Docker.
- About 4 GB of free disk space when building from source, 1.5 GB when pulling release images.
- For a public site: a host name pointing to the server, and ports 80 and 443 reachable from the internet. Certificates are obtained and renewed automatically.
- For release installs: [`cosign`](https://docs.sigstore.dev/cosign/system_config/installation/), which the installer uses to verify what it downloads.

## Quick install

Until the first signed release is published, install from a checkout:

```bash
git clone https://github.com/Goose254/jalon.git
cd jalon
./install.sh --from-source
```

The installer asks for the host name (for example `jalon.example.com`) and the first administrator's address, then:

1. checks Docker, the free ports and the disk space;
2. builds the `jalon-api` and `jalon-web` images from the checkout (or, without `--from-source`, pulls them and verifies their signatures);
3. writes `.env` with freshly generated secrets, readable by its owner only;
4. applies the database migrations and starts the stack;
5. creates the first administrator's invitation and prints its link.

Open the link, choose a password and set up a second factor. The invitation is valid for three days; `jalon admin-invite` creates another while no administrator exists yet.

The default directory is `/opt/jalon`. The installer needs no special rights beyond those required to use Docker and to write to that directory. Running it again on the same directory keeps the existing `.env`, never regenerates a secret, applies pending migrations and starts the stack.

## Options

| Option                 | Meaning                                                                                        |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| `--dir DIR`            | Installation directory (default `/opt/jalon`)                                                  |
| `--host NAME`          | Host name users open: a public name, `localhost` or an IP address                              |
| `--admin-email EMAIL`  | Address of the first administrator                                                             |
| `--http-port PORT`     | Host port for HTTP (default 80)                                                                |
| `--https-port PORT`    | Host port for HTTPS (default 443)                                                              |
| `--bind ADDRESS`       | Address the ports are bound to (default `0.0.0.0`; `127.0.0.1` keeps them local)               |
| `--http`               | Plain HTTP for a host name (implied for `localhost` and IP addresses)                          |
| `--behind-proxy`       | Another proxy terminates TLS in front of the stack                                             |
| `--trusted-proxy CIDR` | With `--behind-proxy`: that proxy's address as the stack sees it (default `private_ranges`)    |
| `--project-name NAME`  | Docker Compose project name (default `jalon`); it prefixes container and volume names          |
| `--from-source`        | Build the images from the checkout instead of pulling verified release images                  |
| `--version VERSION`    | Release to install (default: the latest)                                                       |
| `--yes`                | Ask nothing; needs `--host` and `--admin-email`. Without a terminal and without it, it refuses |

Non-interactive example:

```bash
./install.sh --from-source --yes --host jalon.example.com --admin-email admin@example.com
```

## Three ways to serve the site

The installer derives the matching settings (`APP_ORIGIN`, cookie names, `SESSION_COOKIE_SECURE`, `TRUSTED_PROXY_HOPS`) for each case. They are plain lines of `.env`; see [`configuration.md`](configuration.md).

| Case                          | Chosen when                                        | What you get                                                                                                                        |
| ----------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Public host name              | `--host` is a name, no other flag                  | HTTPS with automatic certificates, HTTP redirected to HTTPS, production settings                                                    |
| Trial on `localhost` or an IP | `--host` is `localhost` or an address, or `--http` | Plain HTTP on the HTTP port, no certificate. Cookies are not Secure: do not put real data in a trial install                        |
| Behind another TLS terminator | `--behind-proxy`                                   | Plain HTTP on the HTTP port, production settings, the proxy in front is trusted for the client address; `--host` is the public name |

Why the trial differs: the API in production mode requires `__Host-` cookies with the Secure flag, which a browser refuses over plain HTTP. A trial install therefore runs the API in development mode with ordinary cookie names. Use a public host name, or `--behind-proxy`, for anything real.

With a custom HTTP/HTTPS port, the address you type in the browser must carry it (`http://localhost:8480`); the installer records that origin. Automatic certificates require the internet to reach ports 80 and 443.

## Behind a reverse proxy you already run

Either of these keeps the stack's own services unchanged.

**Keep the bundled proxy on plain HTTP.** Install with `--behind-proxy --host jalon.example.com --http-port 8080 --bind 127.0.0.1`, and point your proxy at `http://127.0.0.1:8080`. Your proxy must terminate TLS for the host name and pass the original `Host` header and `X-Forwarded-For`. Use `--trusted-proxy` when your proxy does not come from a private address as seen by the stack.

**Use Traefik directly.** `deploy/compose.behind-proxy.yaml` is the same stack without the bundled proxy: no published port, Traefik labels for the host `JALON_HOST` on the `websecure` entry point with a `letsencrypt` resolver, and the external network `traefik-public`. Copy it with `.env` (see `deploy/env.example`) and run:

```bash
docker compose -f compose.behind-proxy.yaml up -d --wait
```

It applies the migrations through the `migrate` service before the API starts, like the main stack.

## Managing the stack

The installer leaves a control script in the installation directory:

| Command                      | Effect                                                                                 |
| ---------------------------- | -------------------------------------------------------------------------------------- |
| `jalon start`                | Applies pending migrations, then starts the stack                                      |
| `jalon stop`                 | Stops it; data is kept                                                                 |
| `jalon restart`              | Stops, then starts                                                                     |
| `jalon status`               | Shows every service and its health                                                     |
| `jalon logs [service]`       | Follows the logs of all services or one (`proxy`, `web`, `api`, `postgres`, `valkey`)  |
| `jalon admin-invite <email>` | Creates the first administrator's invitation (refused once one exists)                 |
| `jalon admin-reset <email>`  | Creates a password-reset invitation for an administrator                               |
| `jalon backup`               | Writes `backups/<timestamp>/` with `database.dump` and `attachments.tar.gz` (mode 700) |
| `jalon version`              | Prints the installed version                                                           |

Restore a database dump into an empty database with `pg_restore` (`docker compose exec -T postgres pg_restore -U jalon -d jalon --clean --if-exists < database.dump`). Keep `.env` with your backups: without `APP_ENCRYPTION_KEY` the stored second-factor secrets are unreadable.

## First sign-in

Open the invitation link, choose a password (at least the length the form states; common passwords are refused) and enrol a second factor: an authenticator app, or a passkey. Store the recovery codes shown at the end.

## GitLab sign-in

Optional. Jalon can open sessions through a GitLab instance (OpenID Connect).

1. In GitLab create a confidential application with the scopes `openid`, `profile` and `email`, and the redirect URI `<APP_ORIGIN>/api/auth/oidc/callback`, for example `https://jalon.example.com/api/auth/oidc/callback`.
2. In `.env` set `OIDC_ISSUER` (the instance address, HTTPS required in production), `OIDC_CLIENT_ID` and `OIDC_CLIENT_SECRET`. All three, or none.
3. Run `jalon restart`.

Only invited or approved people get in; any other GitLab account files an access request that an administrator approves or refuses. Jalon does not ask GitLab accounts for a second factor: it relies on the two-factor authentication your GitLab enforces, so enable it for every account of that instance. The API must be able to reach the instance over HTTPS.

## What the installer does not do

It never installs Docker, never opens a firewall port, and never changes anything outside the installation directory and Docker's own objects (containers, networks, volumes, images).

## Uninstall

From the installation directory, `docker compose down -v` removes the containers, networks and **all data volumes**; take a `jalon backup` first if you may want the data. Then delete the directory, and remove the images with `docker image rm` if you wish.
