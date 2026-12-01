# Installing Jalon

Jalon runs as a Docker Compose stack: a reverse proxy (Caddy), the web application, the API, PostgreSQL and Valkey. The installer puts everything in one directory, generates every secret on your machine and prints the address of the first-run screen, where you finish the setup in the browser.

## Requirements

- A Linux server (or any machine) with Docker Engine and the Docker Compose plugin (`docker compose version` must work), and permission to use Docker.
- About 4 GB of free disk space when building from source, 1.5 GB when pulling release images.
- For a public site: a host name pointing to the server, and ports 80 and 443 reachable from the internet. Certificates are obtained and renewed automatically.
- For release installs and updates: [`cosign`](https://docs.sigstore.dev/cosign/system_config/installation/), which is used to verify what is downloaded.

## Quick install

Until the first signed release is published, install from a checkout:

```bash
git clone https://github.com/Goose254/jalon.git
cd jalon
./install.sh --from-source
```

The installer asks for the host name (for example `jalon.example.com`), then:

1. checks Docker, the free ports and the disk space;
2. builds the `jalon-api` and `jalon-web` images from the checkout (or, without `--from-source`, pulls them and verifies their signatures);
3. writes `.env` with freshly generated secrets, readable by its owner only;
4. applies the database migrations and starts the stack (the control script `jalon` and its `lib/` directory are installed beside `compose.yaml`);
5. creates a one-time setup link and prints it on a single line (`First run, valid 24 hours ...: https://jalon.example.com/installation#<token>`).

Open that address. The first-run screen checks the installation, then asks for the instance name and time zone, an optional mail server, and the first administrator, whose password and second factor are chosen in the same screens as an invitation. When it ends, you are signed in as that administrator and the screen is gone for good.

### The first-run screen and its setup link

- The address carries the setup secret after the `#`, so it never reaches the server or a proxy log. The page reads it, keeps it in the browser's session storage until the setup ends, and removes it from the address bar.
- The secret is 256 random bits. Only its SHA-256 hash is stored (in the database); the plain value is printed once and rests nowhere on disk. It is valid 24 hours, is compared in constant time, and every first-run route is rate limited per address. A wrong, missing or expired secret gets the same `404` as an instance that is already set up.
- `jalon setup-link` prints a fresh address and invalidates the previous one, while the instance is not set up. Run it when the link is lost or expired.
- Until the setup ends, every other address of the application, `/connexion` included, shows a neutral page saying the instance is not configured yet. It has no link and no hint about how to reach the first-run screen.
- The setup is over as soon as the first administrator is activated. It then never reopens, even if every administrator is deleted or deactivated later: a lost administrator access is recovered with `jalon admin-invite <email>` (see [`operations.md`](operations.md#recovering-access)).
- Running from source without the installer (`pnpm dev`), the API prints the same address in its log once at start. In production the API never creates a setup secret by itself: with none, the first-run screen stays closed and the log tells you to run `jalon setup-link`.

### Unattended installs: `--admin-email`

With `--admin-email`, the installer creates the first administrator's invitation from the command line instead, prints its link, and makes no setup link: the first-run screen stays closed. Accepting that invitation (password, second factor) completes the setup. The invitation is valid for three days; `jalon admin-invite` creates another while no administrator exists yet. The instance name, time zone, mail and single sign-on are then set in **Administration > Paramètres de l'instance**.

The default directory is `/opt/jalon`. The installer needs no special rights beyond those required to use Docker and to write to that directory. Running it again on the same directory repairs the installation: it keeps the existing `.env`, never regenerates a secret, applies pending migrations and starts the stack. It refuses when the checkout or the requested `--version` differs from the installed version, and points to `jalon update`, which is the only way to change version.

## Options

| Option                 | Meaning                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| `--dir DIR`            | Installation directory (default `/opt/jalon`)                                                   |
| `--host NAME`          | Host name users open: a public name, `localhost` or an IP address                               |
| `--admin-email EMAIL`  | Unattended installs: invite the first administrator from the command line (no first-run screen) |
| `--http-port PORT`     | Host port for HTTP (default 80)                                                                 |
| `--https-port PORT`    | Host port for HTTPS (default 443)                                                               |
| `--bind ADDRESS`       | Address the ports are bound to (default `0.0.0.0`; `127.0.0.1` keeps them local)                |
| `--http`               | Plain HTTP for a host name (implied for `localhost` and IP addresses)                           |
| `--behind-proxy`       | Another proxy terminates TLS in front of the stack                                              |
| `--trusted-proxy CIDR` | With `--behind-proxy`: that proxy's address as the stack sees it (default `private_ranges`)     |
| `--project-name NAME`  | Docker Compose project name (default `jalon`); it prefixes container and volume names           |
| `--from-source`        | Build the images from the checkout instead of pulling verified release images                   |
| `--version VERSION`    | Release to install (default: the latest)                                                        |
| `--yes`                | Ask nothing; needs `--host`. Without a terminal and without it, it refuses                      |

Non-interactive example:

```bash
./install.sh --from-source --yes --host jalon.example.com
```

The last line it prints is the first-run address. Add `--admin-email admin@example.com` to skip the first-run screen.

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

Any of these keeps the stack's own services unchanged.

**Keep the bundled proxy on plain HTTP.** Install with `--behind-proxy --host jalon.example.com --http-port 8080 --bind 127.0.0.1`, and point your proxy at `http://127.0.0.1:8080`. Your proxy must terminate TLS for the host name and pass the original `Host` header and `X-Forwarded-For`. Use `--trusted-proxy` when your proxy does not come from a private address as seen by the stack.

**Keep the bundled proxy and attach it to a proxy that runs in Docker.** This keeps the `jalon` control script (backup, restore, update, doctor) fully usable. Install with `--behind-proxy --host jalon.example.com --http-port 8080 --bind 127.0.0.1`, then put what belongs to your site in a file named `compose.local.yaml` next to `compose.yaml`. When that file exists, the control script and the installer merge it on top of `compose.yaml` for every command, and updates never touch it. Example for a Traefik that watches Docker labels on an external network named `proxy`:

```yaml
services:
  proxy:
    networks:
      - proxy
    labels:
      traefik.enable: 'true'
      traefik.docker.network: proxy
      traefik.http.routers.jalon.rule: Host(`jalon.example.com`)
      traefik.http.routers.jalon.entrypoints: websecure
      traefik.http.routers.jalon.tls.certresolver: letsencrypt
      traefik.http.services.jalon.loadbalancer.server.port: '80'

networks:
  proxy:
    external: true
```

Run `./jalon restart` after creating or changing the file. Traefik forwards WebSocket upgrades (needed by `/collab`) without extra settings. Set `--trusted-proxy` to the subnet of that network when it is not a private range. Keep a copy of `compose.local.yaml` with your backups: `jalon backup` does not include it.

**Use Traefik directly.** `deploy/compose.behind-proxy.yaml` is the same stack without the bundled proxy: no published port, Traefik labels for the host `JALON_HOST` on the `websecure` entry point with a `letsencrypt` resolver, and the external network `traefik-public`. Copy it with `.env` (see `deploy/env.example`) and run:

```bash
docker compose -f compose.behind-proxy.yaml up -d --wait
```

It applies the migrations through the `migrate` service before the API starts, like the main stack.

## Managing the stack

The installer leaves a control script in the installation directory:

| Command                                    | Effect                                                                                                 |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `jalon start`                              | Applies pending migrations, then starts the stack                                                      |
| `jalon stop`                               | Stops it; data is kept                                                                                 |
| `jalon restart`                            | Stops, then starts                                                                                     |
| `jalon status`                             | Shows every service and its health                                                                     |
| `jalon logs [service]`                     | Follows the logs of all services or one (`proxy`, `web`, `api`, `postgres`, `valkey`)                  |
| `jalon setup-link`                         | Prints a fresh first-run address (the previous one stops working); refused once the instance is set up |
| `jalon admin-invite <email>`               | Creates the first administrator's invitation (refused once one exists)                                 |
| `jalon admin-reset <email>`                | Creates a password-reset invitation for an administrator                                               |
| `jalon backup`                             | Writes `backups/<timestamp>/` with the database dump, the attachments, the version and checksums       |
| `jalon backup verify <directory>`          | Checks a backup is complete and readable, without touching the stack                                   |
| `jalon restore <directory>`                | Replaces the database and the attachments with a backup                                                |
| `jalon restore <directory> --to-scratch`   | Restore drill: loads the backup into a throwaway stack, checks it, removes it                          |
| `jalon doctor`                             | Checks services, versions, migrations, secrets, backups, disk, mail, proxy and certificate             |
| `jalon update [version]`                   | Updates to a signed release; `--from-source <checkout>` for a source installation                      |
| `jalon monitoring-url`                     | Prints the monitoring endpoint's address and a `curl` line that calls it                               |
| `jalon secrets-rotate [--check]`           | Re-seals the stored secrets with the current `APP_ENCRYPTION_KEY` (see the key rotation guide)         |
| `jalon maintenance [job]`                  | Runs the scheduled maintenance jobs now                                                                |
| `jalon import jira\|confluence -- <flags>` | Runs an importer in the `api` container; the files you name are on this machine                        |
| `jalon version`                            | Prints the installed version                                                                           |

The control script is made of `jalon` and the files in `lib/` next to it; keep them together. Day-to-day running, monitoring and recovery are in [`operations.md`](operations.md).

## Update

```bash
/opt/jalon/jalon update              # the latest release
/opt/jalon/jalon update 0.2.0        # a given release
/opt/jalon/jalon update --from-source ~/jalon   # installation made from source, from a newer checkout
/opt/jalon/jalon update --bundle ~/jalon-0.2.0.tar.gz   # a release bundle already on disk
```

An update runs these steps, and stops at the first one that fails:

1. Resolves the target. For a release it downloads the archive and verifies its signature with `cosign` against the repository's release workflow; without `cosign`, or when verification fails, it stops before touching anything and tells you what to install. A version older than the installed one is refused.
2. Checks the upgrade path. Every release declares the oldest version it can be installed over (`minUpgradeFrom`). When yours is older, the updater goes through the required intermediate releases one by one, each with its own backup and rollback.
3. Verifies each image by digest and pulls it, or builds it from the checkout, before anything running is touched.
4. Backs up the database and the attachments into `backups/<timestamp>-pre-update/`.
5. Stops `web` and `api` (not the database, not the proxy). The proxy answers `503` with a short maintenance page and a `Retry-After` header meanwhile.
6. Runs the database migrations with the new image.
7. Starts the new version and waits for its health check (up to 180 seconds; set `JALON_WAIT_TIMEOUT` in the shell to change it).
8. On a failure of step 6 or 7, rolls back (see below).

On success the new version is recorded in `.env`, and only the five most recent `*-pre-update` backups are kept. Downtime is the time of steps 5 to 7. An interruption before step 5 changes nothing; after step 5 the command ignores interrupts until it has finished or rolled back. A lock prevents two updates, or an update and a restore, from running at once.

`--bundle` updates a release installation from a bundle you already have. Its `jalon-<version>.tar.gz.sigstore.json` must sit beside it, and the bundle is verified with `cosign` exactly like a downloaded one (the expected identity comes from the version in its `release.json`); the images are still pulled by digest and verified. A version given with it must match the bundle's.

A checkout of the version already installed is rebuilt and switched to like any update (backup, migrations, health check, rollback on failure): its images are tagged with the version and the build time, and earlier ones stay on the machine until you remove them with `docker image rm`. `--from-source` is the only unsigned path and works only for an installation that was itself made from source (`JALON_INSTALL_KIND=source` in `.env`); a release installation cannot use it, and a source installation cannot take a release.

The API checks its database before it starts listening: it refuses to start, with a log line naming the migrations in question, when the database holds a migration its image does not know, or lacks one its image carries. Migrations are applied only by the `migrate` step of install, start and update.

## Backup and restore

`jalon backup` writes `backups/<timestamp>/` (mode 700) holding `database.dump` (a PostgreSQL custom-format dump), `attachments.tar.gz`, `version` and `checksums`. `jalon backup verify <directory>` checks a backup and `jalon restore <directory> --to-scratch` proves it loads, both without touching the running stack; see [`operations.md`](operations.md#backups). `.env` is not copied, because it holds the secrets: keep it somewhere safe with your backups, since without `APP_ENCRYPTION_KEY` the stored second-factor secrets are unreadable. Copy backups off the machine; the ones on the same disk do not survive its loss.

```bash
/opt/jalon/jalon restore /opt/jalon/backups/20260101T120000Z
```

It asks for confirmation (`--yes` skips the question), stops the application, keeps a safety copy of the current state in `backups/<timestamp>-pre-restore/`, loads the dump into a fresh database and swaps it in, restores the attachments, starts the application and waits for its health check. A backup whose recorded version differs from the running one is refused, because the application would refuse to start on that schema; `--force` overrides this. Sessions and queues live in Valkey and are not part of a backup.

## If an update fails

From step 5 on, a failed step 6 (migrations) or 7 (health check) rolls back automatically: the previous stack files and `.env` values are put back, the database and attachments are restored from the backup of step 4, the previous version is started and checked, and the command exits non-zero after printing what happened. Your data is exactly as it was before the update; read the output above the report for the cause (the migration error, or the last lines of the API log).

If the rollback itself fails, the command says so, exits with status 2 and names the backup. The data is safe in that backup; to finish by hand, set `JALON_VERSION`, `JALON_API_IMAGE` and `JALON_WEB_IMAGE` in `.env` back to the previous values, put the previous `compose.yaml` back (kept in `.update-previous/`) and run `jalon restore <backup> --force`.

A failure before step 5 (a signature that does not verify, an image that cannot be pulled, a failed backup) leaves everything untouched. To go back to an older version after a successful update, restore the `-pre-update` backup taken for it with `jalon restore --force` and set the version values in `.env` back; downgrading through `update` is refused.

## First sign-in

Open the invitation link, choose a password (at least the length the form states; common passwords are refused) and enrol a second factor: an authenticator app, or a passkey. Store the recovery codes shown at the end.

## GitLab sign-in

Optional. Jalon can open sessions through a GitLab instance (OpenID Connect).

1. In GitLab create a confidential application with the scopes `openid`, `profile` and `email`, and the redirect URI `<APP_ORIGIN>/api/auth/oidc/callback`, for example `https://jalon.example.com/api/auth/oidc/callback`.
2. In `.env` set `OIDC_ISSUER` (the instance address, HTTPS required in production), `OIDC_CLIENT_ID` and `OIDC_CLIENT_SECRET`. All three, or none.
3. Run `jalon restart`.

Only invited, approved or linked people get in; any other GitLab account files an access request that an administrator approves or refuses. Jalon does not ask GitLab accounts for a second factor: it relies on the two-factor authentication your GitLab enforces, so enable it for every account of that instance, linked accounts included. The API must be able to reach the instance over HTTPS.

### People who already have a Jalon account

A matching email address never links anything by itself: whoever controls a GitLab account does not thereby take the local account with the same address. There are two ways to link on purpose.

- **By the person.** Sign in with the password and second factor, then open Account > Security, section "Connexion par GitLab" (the button label you set), and choose "Associer mon compte". Jalon asks for the current password again, sends the browser to GitLab, and attaches the GitLab identity to the signed-in account when it comes back. The GitLab address must be confirmed there, but it does not have to equal the Jalon address. One GitLab identity per account, and an identity already attached to another account is refused. "Dissocier" detaches it (current password required) and is refused when the account would be left without a password and a second factor. From then on, "Continuer avec GitLab" opens a session on that account, with no second factor asked by Jalon.
- **By an administrator.** An access request whose address matches an active person account is flagged "Cette adresse correspond au compte de ...". Approving it, after a confirmation, links the GitLab identity to that account instead of creating one. A service account, a deactivated account, or an account that already has a GitLab identity cannot receive it (conflict), and linking to an instance administrator account needs the approver to hold every instance key (see [administration.md](security/administration.md)).

When a sign-in does not succeed, the screen tells the person which kind of problem it was: GitLab unreachable or answering badly, address not confirmed, request sent and waiting, request refused, account deactivated. For an address that has a local account but no linked identity it says only that a request was sent, exactly as for an unknown address. If the provider rejects the code exchange, the `auth.oidc.failure` audit event carries its OAuth error code (`providerError`, for example `invalid_client`) next to the reason.

## What the installer does not do

It never installs Docker, never opens a firewall port, and never changes anything outside the installation directory and Docker's own objects (containers, networks, volumes, images).

## Uninstall

From the installation directory, `docker compose down -v` removes the containers, networks and **all data volumes**; take a `jalon backup` first if you may want the data. Then delete the directory, and remove the images with `docker image rm` if you wish.
