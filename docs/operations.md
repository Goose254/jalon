# Operating Jalon

This guide is for the person who runs a production instance: what runs where, what to back up, how to restore, how to update, what to watch and what to do when something breaks. It assumes the stack was installed with `install.sh` (see [`install.md`](install.md)) in `/opt/jalon` and that you use the control script `/opt/jalon/jalon`. Run the commands from that directory.

Every command in this guide was run against a stack built from source, except where a line says otherwise. The [Limits](#limits) section lists what Jalon does not do today.

## What runs where

One Docker Compose project, named by `COMPOSE_PROJECT_NAME` in `.env` (`jalon` by default). Docker prefixes container, network and volume names with it.

| Service      | Image                        | Role                                                                         | Port inside the stack |
| ------------ | ---------------------------- | ---------------------------------------------------------------------------- | --------------------- |
| `proxy`      | `caddy:2.11.4-alpine`        | The only service that publishes ports. TLS, routing, maintenance page        | 80 and 443            |
| `proxy-init` | `caddy:2.11.4-alpine`        | Gives the proxy ownership of its data volume, then exits                     | none                  |
| `web`        | `jalon-web` (nginx)          | The static web application                                                   | 8080                  |
| `api`        | `jalon-api`                  | The API, the co-editing WebSocket, the webhook and GitLab workers            | 3000                  |
| `migrate`    | `jalon-api`                  | Applies database migrations, then exits. The `api` starts only after it ends | none                  |
| `postgres`   | `postgres:17.12-alpine`      | The database                                                                 | 5432                  |
| `valkey`     | `valkey/valkey:9.1.3-alpine` | Sessions, rate limits and short-lived state (see [Valkey](#valkey))          | 6379                  |

The proxy publishes `JALON_HTTP_PORT` (80) and `JALON_HTTPS_PORT` (443) on `JALON_BIND_ADDRESS`. Nothing else is published. The proxy sends `/api`, `/hooks` and `/collab` to the `api` and everything else to `web`. All services except `proxy-init` and `migrate` restart on their own (`restart: unless-stopped`), so the stack comes back after a reboot as long as the Docker daemon starts at boot.

Networks (all prefixed by the project name):

| Network  | Members                                | Route out |
| -------- | -------------------------------------- | --------- |
| `public` | `proxy`                                | yes       |
| `edge`   | `proxy`, `web`, `api`                  | no        |
| `data`   | `api`, `migrate`, `postgres`, `valkey` | no        |
| `egress` | `api`                                  | yes       |

The database and Valkey have no route out. The `api` reaches the internet (mail, GitLab, webhooks, Atlassian during an import) only through `egress`.

Volumes:

| Volume          | Mounted in                             | Holds                                                               |
| --------------- | -------------------------------------- | ------------------------------------------------------------------- |
| `postgres_data` | `postgres`                             | The database: all tickets, pages, accounts, history, the audit log  |
| `attachments`   | `api`, at `/var/lib/jalon/attachments` | One file per ticket attachment and per page attachment              |
| `valkey_data`   | `valkey`                               | The append-only file of Valkey                                      |
| `caddy_data`    | `proxy`                                | Certificates and the proxy's account with the certificate authority |

Files in the installation directory: `compose.yaml`, `Caddyfile`, `env.example`, `jalon` and `lib/` (replaced by every update), `.env` (yours), `backups/` (written by `jalon backup`).

## What to back up

| What                                   | Where it lives             | Covered by `jalon backup`  | Without it                                                                                       |
| -------------------------------------- | -------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------ |
| The database                           | `postgres_data`            | yes (`database.dump`)      | Everything is lost                                                                               |
| The attachments                        | `attachments`              | yes (`attachments.tar.gz`) | Tickets and pages are intact, their files are gone (the page shows the file, the download fails) |
| `.env`, above all `APP_ENCRYPTION_KEY` | the installation directory | **no, on purpose**         | See below. Everything else in `.env` can be regenerated or re-typed                              |
| Certificates                           | `caddy_data`               | no                         | Caddy obtains new ones on start (rate limits of the certificate authority apply)                 |
| Valkey                                 | `valkey_data`              | no                         | Everybody signs in again; nothing else (see [Valkey](#valkey))                                   |

`.env` holds the database password and the encryption key, so a backup that included it would be a secret in itself. Keep a copy of `.env` in a password manager or an encrypted vault, apart from the backups. It changes rarely (an update rewrites only `JALON_VERSION`, `JALON_API_IMAGE` and `JALON_WEB_IMAGE`).

### What is lost if `APP_ENCRYPTION_KEY` is lost

The key seals four kinds of secret in the database with AES-256-GCM (the code is `apps/api/src/crypto/`; each sealed value is `v1.` followed by a nonce, a tag and the ciphertext):

| Sealed secret                           | Where                              | When the key is wrong or lost                                                                                              |
| --------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Authenticator-app (TOTP) secrets        | `totp_credential.secret_encrypted` | The password step still works; the authenticator step answers a server error (HTTP 500). Verified.                         |
| Webhook signing secrets                 | `webhook.secret_sealed`            | Every delivery of that webhook fails with the code `internal` and is retried, then abandoned (see `WEBHOOK_DISABLE_AFTER`) |
| GitLab connection tokens                | `gitlab_connection.token_sealed`   | Jalon cannot call GitLab for that connection                                                                               |
| GitLab link secrets (incoming webhooks) | `gitlab_link.hook_secret_sealed`   | Every event GitLab sends for that link answers a server error                                                              |

Everything else keeps working. Passwords are stored as argon2id hashes. Session identifiers, API tokens, invitation tokens and recovery codes are stored as SHA-256 hashes. Passkeys hold only public keys. None of them depend on the key.

If the key is lost for good:

1. Generate a new one: `openssl rand -base64 32`. Put it in `.env` as `APP_ENCRYPTION_KEY` and run `jalon restart`.
2. People with a passkey or recovery codes can still sign in. For the others, run `jalon admin-reset <email>` (see [Recovering access](#recovering-access)): it discards their old second factors and lets them enrol again.
3. Rotate the secret of every webhook (`POST /api/projects/:projectId/webhooks/:webhookId/rotate-secret`) and give the new one to its receiver.
4. Re-enter the token of every GitLab connection, and re-create every GitLab link (see [`gitlab.md`](gitlab.md)). This step was not run.

`jalon doctor` and the restore drill open every sealed secret with the key in `.env` and report any that fail, without printing them.

## Backups

### Take one

```bash
/opt/jalon/jalon backup
```

It needs the stack running and writes `backups/<UTC timestamp>/` (mode 700) holding:

| File                 | Content                                                              |
| -------------------- | -------------------------------------------------------------------- |
| `database.dump`      | `pg_dump --format=custom` of the `jalon` database                    |
| `attachments.tar.gz` | The attachments volume, read through the `api` image with no network |
| `version`            | The installed Jalon version at the time                              |
| `checksums`          | SHA-256 of the two data files above, in `sha256sum` format           |

The stack keeps running during a backup. The dump is consistent as of its start; the attachments are copied after it. A file uploaded in between can be in the archive without a row in the dump (harmless). A file deleted in between is the reverse: a row in the dump whose file is not in the archive. The restore drill reports such rows. Back up at a quiet hour.

A backup made before `checksums` existed has no such file; the tools below say so and check what they can.

### Schedule it

`jalon backup` needs no terminal. A crontab entry for the user that runs Docker, every night at 02:30 server time:

```
30 2 * * * /opt/jalon/jalon backup >> /var/log/jalon-backup.log 2>&1
```

It was run with an empty environment and no terminal (`env -i PATH=/usr/bin:/bin HOME=$HOME ./jalon backup </dev/null`) and succeeded. The cron entry itself was not installed.

### Retention

`jalon backup` never deletes anything. Plan the disk: every backup is a full dump plus a full copy of the attachments, with no compression of the dump beyond its own format and no sharing between backups. The other directories in `backups/` follow their own rules:

| Directory suffix | Written by      | Kept                                                                   |
| ---------------- | --------------- | ---------------------------------------------------------------------- |
| none             | `jalon backup`  | until you delete it                                                    |
| `-pre-update`    | `jalon update`  | the five most recent; older ones are removed after a successful update |
| `-pre-restore`   | `jalon restore` | until you delete it                                                    |

To keep two weeks of manual backups (list first, then delete):

```bash
find /opt/jalon/backups -maxdepth 1 -type d -name '????????T??????Z' -mtime +14 -print
find /opt/jalon/backups -maxdepth 1 -type d -name '????????T??????Z' -mtime +14 -exec rm -rf {} +
```

### Copy it off the machine

Backups on the same disk do not survive the loss of the disk. Copy each one to another machine, with its checksums:

```bash
rsync -a --partial /opt/jalon/backups/20260101T023000Z backup-host.example.com:/srv/jalon-backups/
```

A plain `cp -a` of a backup directory was exercised; `rsync` is the same operation over ssh and was not run. Keep the copy private: the dump holds every ticket, page and account, and the attachments hold every file. Encrypt the destination if it is not yours.

### Verify a backup

```bash
/opt/jalon/jalon backup verify /opt/jalon/backups/20260101T023000Z
```

It never touches the running stack. It checks that:

1. `database.dump`, `attachments.tar.gz` and `version` are present, and prints their sizes;
2. the recorded version is the running one (a warning when not);
3. both data files match `checksums` (a failure for a damaged or truncated copy; a warning when the backup has no checksums);
4. the attachments archive is a readable gzip and tar, with no absolute path and no `..`, and counts its files;
5. `pg_restore --list` reads the dump in a throwaway container with no network, and the dump holds the migration history and table data.

Each line starts with `OK`, `WARN` or `FAIL`. It exits 1 when one fails. This proves the files are whole. It does not load the dump: the restore drill does.

Run it on the copy at the other end, after the transfer, as well as on the original.

### Prove a backup restores: the drill

```bash
/opt/jalon/jalon restore /opt/jalon/backups/20260101T023000Z --to-scratch
```

It loads the backup into a throwaway Compose project named `jalon-drill-<timestamp>` and removes it at the end, whatever the outcome. It does not touch the running stack:

- the scratch project has its own volumes, no published port and no `egress` network, so it cannot send a webhook or a mail, or call GitLab, from a restored copy of your data;
- it is built from the `compose.yaml` and the `.env` of this installation, under another project name, so it uses the same images and the same encryption key.

It then checks, one line each: the dump and the attachments load; the migrations step finds nothing to apply; the `api` starts (it checks its schema before it listens) and passes its health check; `/healthz` answers; row counts (users, projects, tickets, ticket attachments, spaces, pages, page attachments, audit events); every attachment row of the database has its file on the volume with the recorded size and SHA-256; the encryption key opens every stored secret. It prints the time it took and exits 1 if any check failed.

Run it after every change of version, and at least monthly. The time it prints, plus the time to copy the backup, is a fair estimate of how long a restore takes on this machine. Over the nearly empty database of the proof it took 22 to 29 seconds; it grows with your data and has not been measured on a large one.

## Restore

### On this machine

```bash
/opt/jalon/jalon restore /opt/jalon/backups/20260101T023000Z
```

It checks the backup first (the checks of `jalon backup verify`); a backup that fails is refused before anything is stopped. Then it asks for confirmation (`--yes` skips the question; without a terminal it refuses unless you pass `--yes`) and:

1. takes the lock, so no update or second restore runs at the same time;
2. starts `postgres` and stops `web` and `api` (the proxy answers with a maintenance page and `503`);
3. keeps the current state in `backups/<timestamp>-pre-restore/`;
4. loads the dump into a fresh database, `jalon_restore`, and only then swaps it in for `jalon`. A dump that does not load leaves the live database in place (the application then stays stopped: run `jalon start`);
5. replaces the content of the attachments volume with the archive;
6. starts the stack and waits for its health check.

A backup taken at another version than the running one is refused, because the API refuses to start on a schema that differs from its image's. `--force` overrides this, and also a failed check or a failed safety backup.

Everything written since the backup is lost. Valkey is not touched: see [Valkey](#valkey).

### On a second machine

Use this to move Jalon, to rebuild after the loss of a machine, or to practise.

1. Install the same version on the new machine. For a release, `./install.sh --version X.Y.Z` with `X.Y.Z` read from the `version` file of the backup; from source, a checkout of that version. The installer needs `--host` and `--admin-email`; the invitation it prints is discarded by the restore.
2. Copy the backup directory to the new machine.
3. Put the old `APP_ENCRYPTION_KEY` in the new `.env`, keep the mode 600, and run `jalon restart`. Nothing else of the old `.env` is needed: the new database password is generated by the installer and the dump contains no password.
4. Run `jalon restore <directory> --yes`.
5. Run `jalon doctor`. The `Secrets` line must say that the key opens every stored secret.
6. Point the host name at the new machine.

This sequence was run with the second stack on the same host, under another project name and other ports, from a backup copied to another directory, and the administrator then signed in with the password and the authenticator code. Changing the host name was not run. It matters: passkeys are bound to the host name of `APP_ORIGIN`, so after a change of name they stop working (passwords, authenticator codes and recovery codes still do), and every user must sign in again.

If `jalon doctor` reports that the key does not open the secrets, the key in `.env` is not the one the backup was taken with.

## Updates and rollback

[`install.md`](install.md#update) describes `jalon update` step by step. In short, it verifies the release (cosign), fetches the images, backs up into `backups/<timestamp>-pre-update/`, stops `web` and `api`, runs the migrations with the new image, starts the new version and waits for its health check. A failure of the migrations or of the health check rolls back on its own: the previous stack files and `.env` values are put back, the database and the attachments are restored from that backup, and the previous version is started.

- **Upgrade path.** Each release declares the oldest version it can be installed over, in `deploy/min-upgrade-from` and in `release.json` (`minUpgradeFrom`). It is `0.1.0` today. If your version is older, the updater installs the intermediate releases one by one, each with its own backup and rollback.
- **Schema check.** Migrations are applied only by the `migrate` step. When it starts, the API compares the migrations of the database with those its image carries and refuses to start, with a log line naming them, if the database holds one the image does not know or lacks one the image carries. This is why an application-only rollback is impossible: going back to an older image on a migrated database does not start. The database restore is the rollback.
- **Downgrades** through `jalon update` are refused. To go back after a successful update, follow [`install.md`](install.md#if-an-update-fails): set the three version values in `.env` back, put the previous stack files back, and `jalon restore <pre-update backup> --force`. This path was not exercised, because it needs two versions.
- **Before you update**: run `jalon doctor` and `jalon backup verify` on the latest backup; after it, run `jalon doctor` again.
- Migrations are additive within a release line (columns and tables are added, nothing is dropped or renamed), so the previous version understands the new schema until a later release removes something.

## Logs

`jalon logs` follows the logs of every service, `jalon logs api` of one (`proxy`, `web`, `api`, `postgres`, `valkey`). They go to Docker's logging driver, so they follow whatever the Docker daemon is configured for. Docker's default driver does not rotate files: set `max-size` and `max-file` in the daemon configuration (`/etc/docker/daemon.json`, `log-opts`) or the logs grow without bound. This guide did not change a daemon configuration.

What each service writes:

| Service    | Content                                                                                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api`      | Start-up lines (the routes it mapped, the port), warnings and errors, with stack traces for unexpected errors. There is no line per request                      |
| `proxy`    | Caddy's own JSON events (certificates, start-up). There is no access log                                                                                         |
| `web`      | One nginx access line per request for the static files (address, request line, status, user agent), including the container's own health check every ten seconds |
| `postgres` | PostgreSQL's usual start-up and error messages                                                                                                                   |
| `valkey`   | Valkey's usual start-up messages                                                                                                                                 |

By design the application never writes passwords, session identifiers, API tokens, invitation links, webhook secrets or GitLab tokens to a log: sessions are keyed by their hash, tokens and the importers' API token are never printed, and the code comments and the security documents say so. This was read, not proved by an audit of every log call. The audit log of the application (who did what) is in the database, not in the logs.

The web access lines include the client address and the path. Treat the logs as personal data under your own rules.

## Health and monitoring

### The health endpoint

`GET /healthz` on the API reports `{"status":"ok","database":"up","valkey":"up"}` with status 200, or the same shape with `"degraded"` and status 503 when the database or Valkey does not answer within two seconds. It is the container health check of the `api`.

It answers only when the connection comes from the loopback interface of the API container (the socket address is checked, not a header), and the proxy has no route to it: through the proxy, `/healthz` and `/api/healthz` both answer 404. So it cannot be reached from outside, by design.

### Monitoring from outside without exposing it

Three ways, from the strongest check to the weakest. All were run.

1. **On the server, through Docker.** This calls `/healthz` from inside the container and exits 0 or non-zero:

   ```bash
   cd /opt/jalon && docker compose exec -T api wget -q -O /dev/null http://127.0.0.1:3000/healthz
   ```

   Run it from cron, from your monitoring agent (Nagios, Zabbix, Prometheus's `node_exporter` textfile collector) or from a heartbeat job that calls an external service only when it succeeds.

2. **`jalon doctor`.** It does the same and much more, and exits 1 when a check fails (see [The doctor](#the-doctor)). Run it from cron or an agent and alert on the exit status.

3. **A request through the proxy.** `GET /api/auth/methods` needs no sign-in, returns 200 and `{"password":true,"gitlab":false}`, and crosses the proxy and the API. An uptime service outside your network can poll it to see that the site answers, and its certificate is checked by the service. It does not touch the database, so it cannot tell you the database is down.

Jalon has no endpoint reachable from outside that checks the database and Valkey. If you need one, put the first check behind an agent that pushes its result. See [Limits](#limits).

Also watch, from outside: the certificate expiry date, the free disk space on the server, and the age of the last backup (`jalon doctor` reports the last two).

### The doctor

```bash
/opt/jalon/jalon doctor
```

It changes nothing. It prints one line per check, `OK`, `WARN` (works, but needs attention) or `FAIL` (broken or about to break), each problem with what to do, then a count. It exits 1 when any check fails; warnings do not change the exit status.

| Check        | Reports                                                                                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Services     | Each of `proxy`, `web`, `api`, `postgres`, `valkey` is running and healthy                                                                                                             |
| Version      | The installed version and kind (`release` or `source`), and whether the `api` and `web` containers run the images `.env` names (a mismatch is a warning: `jalon start` recreates them) |
| Health       | `/healthz` answers ok from inside the `api` container                                                                                                                                  |
| Migrations   | The database holds exactly the migrations the `api` image carries (read from the image, not from the running `api`). A difference is a failure with the first name                     |
| Secrets      | `APP_ENCRYPTION_KEY` opens every stored sealed secret                                                                                                                                  |
| Attachments  | Every attachment row has its file on the volume with the recorded size (SHA-256 is left to the drill, because it reads every file)                                                     |
| Valkey       | The append-only file is on and its last write succeeded                                                                                                                                |
| Mail         | `SMTP_URL` is set (a warning when empty)                                                                                                                                               |
| Origin       | `APP_ORIGIN` equals what the proxy settings imply: `https://<host>[:port]` for a public name, `http://<host>[:port]` for a trial, `https://<host>` behind another TLS terminator       |
| Proxy        | A request for `/api/auth/methods` through the bundled proxy, from this machine, reaches the API. For a public name it uses the real host name and certificate                          |
| TLS          | With a public host name: days left on the certificate the proxy serves (a warning under 14 days, a failure when expired). Not applicable on plain HTTP                                 |
| Disk         | Free space where Docker keeps its data and where the backups go (a warning under 5 GiB or 85% used, a failure under 1 GiB or 95% used)                                                 |
| Size         | Database, attachments and backups sizes, for planning                                                                                                                                  |
| Backup       | Age of the newest directory in `backups/` (a warning after 48 hours, or none; set `JALON_BACKUP_MAX_AGE_HOURS` in the calling shell to change the limit)                               |
| Secrets file | `.env` is mode 600                                                                                                                                                                     |

The public-name probe, the TLS expiry reading and the "behind another proxy" origin rule are in the script but were not run: the proof stack serves plain HTTP on `localhost`, so those lines printed "not applicable" or took the plain-HTTP branch. The failure paths of the Valkey, secret and service checks were run (a stopped Valkey, a wrong key).

## Disk and database growth

Nothing in Jalon needs routine database maintenance beyond PostgreSQL's own autovacuum. What grows, and what trims itself:

| What                            | Grows with                                         | Trimmed by                                                                                                                                                                                                                                               |
| ------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Attachments (ticket and page)   | Uploads, up to `ATTACHMENT_MAX_BYTES` (25 MB) each | Deleting the attachment removes its file. Nothing else                                                                                                                                                                                                   |
| Page versions                   | Edits of pages                                     | Per page, the oldest unlabelled versions beyond `PAGE_VERSION_MAX` (100) are deleted when a new one is saved. Labelled versions are never deleted. A version holds the full document state, so a long page with 100 versions is about 100 times its size |
| Webhook deliveries              | Events of projects that have webhooks              | Deliveries that are `done`, `dead` or `skipped` are deleted 14 days after they finished, checked hourly. Pending ones are kept                                                                                                                           |
| GitLab events                   | Events from linked GitLab projects                 | `done` events are deleted 14 days after processing, checked hourly. `dead` events are kept until replayed; `pending` ones until processed                                                                                                                |
| Audit log                       | Every administrative or security-relevant action   | **Nothing.** The table is append-only: a database trigger refuses `UPDATE` and `DELETE`. It grows for the life of the instance                                                                                                                           |
| Ticket history, comments, pages | Use                                                | Nothing                                                                                                                                                                                                                                                  |
| Notifications                   | Use                                                | The code defines a 90-day removal of read notifications, and a 30-day purge of archived pages, but nothing calls either today. See [Limits](#limits)                                                                                                     |
| Sessions, rate limits, caches   | Sign-ins                                           | They expire in Valkey (see below)                                                                                                                                                                                                                        |
| API idempotency records         | `Idempotency-Key` use of API tokens                | Records older than 24 hours are removed when the same token next writes                                                                                                                                                                                  |
| Backups                         | Your schedule                                      | You (see [Retention](#retention))                                                                                                                                                                                                                        |
| Docker logs                     | Time                                               | The daemon's rotation settings, if you set them                                                                                                                                                                                                          |

Measure rather than guess: `jalon doctor` prints the size of the database, the attachments and the backups. To see where the database grows:

```bash
cd /opt/jalon && docker compose exec -T postgres psql -U jalon -d jalon -c \
  "SELECT relname, pg_size_pretty(pg_total_relation_size(oid)) FROM pg_class WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace ORDER BY pg_total_relation_size(oid) DESC LIMIT 10"
```

## Valkey

Valkey runs with `--appendonly yes` and keeps its file in the `valkey_data` volume, so its content survives a restart of the container or of the machine. This was checked: an open session still worked after `jalon restart`. Valkey is not in the backups.

What it holds, with the lifetime the code gives each item:

| Item                                                     | Lifetime                                                |
| -------------------------------------------------------- | ------------------------------------------------------- |
| Sessions, and the index of a user's sessions             | 2 hours idle, 12 hours at most, whichever comes first   |
| Sign-in in progress (between password and second factor) | 5 minutes                                               |
| Invitation enrolment in progress                         | 15 minutes                                              |
| Passkey challenges                                       | 5 minutes                                               |
| Sign-in through GitLab, transaction in progress          | 10 minutes                                              |
| Co-editing connection tickets                            | 60 seconds                                              |
| Rate limits and account lockouts                         | 15 minutes per window for sign-in, 1 minute for the API |
| Cached permissions of each user                          | 10 minutes                                              |
| "Last used" throttle of API tokens                       | 1 minute                                                |

Nothing durable lives there. The queues of webhook deliveries and GitLab events are tables in PostgreSQL, so no queued work is lost with Valkey.

If Valkey is wiped (the volume is removed, or `valkey-cli flushall`):

- everybody is signed out and signs in again (this was run: a session answered 200 before and 401 after);
- sign-ins and invitation enrolments that were in progress start over; an invitation link is not used up until the enrolment completes, so the person opens it again;
- open editing connections close when their session is found missing, and the editors reconnect after signing in;
- rate limits and lockouts reset;
- cached permissions and the other short items are rebuilt on demand.

No data, no ticket, no page and no attachment is lost.

A restore leaves Valkey alone, so sessions and cached permissions created before the restore remain. Cached permissions expire within ten minutes. If you want everybody to sign in again after a restore, flush Valkey:

```bash
cd /opt/jalon && docker compose exec -T valkey valkey-cli flushall
```

Valkey has no password and no published port; only containers on the `data` network can reach it.

## Rotating secrets

| Secret                       | Where                | How to rotate                                                                                                                                                   |
| ---------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session secret               | none                 | Jalon has none. A session identifier is a random 256-bit value kept hashed in Valkey, and the cookie is not signed. To sign everybody out, flush Valkey (above) |
| Database password            | `POSTGRES_PASSWORD`  | Change it in the database first, then in `.env`, then restart (see below)                                                                                       |
| `APP_ENCRYPTION_KEY`         | `.env`               | **Not supported today.** See below                                                                                                                              |
| GitLab sign-in client secret | `OIDC_CLIENT_SECRET` | Create a new secret in GitLab, put it in `.env`, `jalon restart`                                                                                                |
| Mail password                | inside `SMTP_URL`    | Edit `.env`, `jalon restart`                                                                                                                                    |
| API tokens                   | database             | Per token in the interface: revoke, or let it expire (at most one year). Create a new one                                                                       |
| Webhook secrets              | database, sealed     | `POST .../webhooks/:webhookId/rotate-secret`; the old secret stops working at once                                                                              |
| Passwords and second factors | database             | People change their own; `jalon admin-reset <email>` replaces all of a person's factors                                                                         |

**Database password.** The password in `.env` is only used to create the database the first time, so editing the file alone breaks the connection. Run, in this order:

```bash
cd /opt/jalon
NEW=$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')
docker compose exec -T postgres psql -U jalon -d jalon -c "ALTER USER jalon PASSWORD '$NEW'"
sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$NEW|" .env
./jalon restart
```

This was run on the proof stack; `jalon doctor` and a backup passed afterwards. The password is hexadecimal, so it needs no quoting.

**Encryption key.** There is one key, no key identifier is stored with the sealed values, and no command re-encrypts them. Changing `APP_ENCRYPTION_KEY` makes every sealed secret unreadable (see [above](#what-is-lost-if-app_encryption_key-is-lost)). What a real rotation would take, none of which exists today: a one-off program that stops the API, opens each of the four sealed columns with the old key, seals the value with the new key and writes it back in one transaction, and a way to run the old and new keys side by side so a failure can be undone. Until then the only rotation is the recovery procedure above: new key, reset the second factors, rotate the webhook secrets, re-enter the GitLab tokens. Plan it as an outage for people who rely on an authenticator app without recovery codes.

## Recovering access

| Situation                                                                               | Command                                                                                                                                                              |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No active administrator exists (none was ever created, or the last one was deactivated) | `jalon admin-invite <email>` creates an invitation that makes that person an administrator. Valid for three days. It is refused while an active administrator exists |
| An account lost its password or its second factors, administrators included             | `jalon admin-reset <email>` creates a single-use reset link valid for 24 hours                                                                                       |

Both print the link (`Lien : ...`) and whether a mail was sent. Without `SMTP_URL`, hand the link over yourself.

`admin-reset` works on any active account. It revokes the account's sessions at once. The old password and factors stay valid until the link is used; using it sets a new password and **discards every existing second factor, passkey and recovery code**, and the person enrols again and gets new recovery codes. The reset is recorded in the audit log.

The commands run in the `api` container, so the stack must be up. If the API itself does not start, fix that first (see [Troubleshooting](#troubleshooting)).

A person who forgot their password but still has their second factor needs a reset too: there is no self-service reset.

**A restricted page left without a reader.** A page under a view restriction is readable only by the people and groups listed, who must also hold read access to its space. When a grant is removed, a group changes or an account is deactivated and no active reader is left, the operation still succeeds and the page is flagged as orphaned. An orphaned page is hidden from everyone, instance administrators included. An administrator sees the flagged pages in the administration ("Pages restreintes sans lecteur"), or through `GET /api/admin/page-orphans`, and lifts the restriction with `POST /api/admin/page-orphans/:pageId/unrestrict` and a reason of 3 to 500 characters; the page then follows its space's rights again, and the action is audited. Giving access back (a grant, a reactivated account) lifts the flag on its own. Details: [`security/restricted-pages.md`](security/restricted-pages.md).

**Locked out by too many attempts.** Sign-in is limited to 10 attempts per address and 5 per account in 15 minutes, with a lockout that grows. There is no command to clear it; it ends by itself. Behind another proxy, a wrong `TRUSTED_PROXY_HOPS` makes every user appear to come from one address, and the limit then hits everybody (see [Troubleshooting](#troubleshooting)).

## Email

Mail is optional. Without `SMTP_URL`, Jalon sends nothing, logs a warning (`SMTP_URL n'est pas renseignée : courriel non envoyé.`) and shows invitation and reset links only to the person who creates them.

To check that it works:

1. Set `SMTP_URL` (for example `smtp://smtp.example.com:587`) and `MAIL_FROM` in `.env`, then `jalon restart`.
2. Run `jalon doctor`: the `Mail` line must be `OK`.
3. Send a real message: `jalon admin-reset <your address>` on a throwaway account, or invite a colleague. The command prints `Courriel : envoyé.` when the mail server accepted the message, and `Courriel : non envoyé (lien à transmettre à la main).` when it did not. The `api` log then holds the reason (`Envoi du courriel impossible : ...`).

"Accepted" means the SMTP server took the message. Delivery to the inbox is up to that server, its SPF and DKIM records for the domain in `MAIL_FROM`, and the recipient. A mail failure never fails the operation that triggered it. Mail was not tested against a real server in this proof; the not-sent path was run (no `SMTP_URL`).

## Time and time zone

- Run an NTP client on the host. Authenticator codes are valid for the current 30-second step and one step either side, so a clock that is more than about 30 seconds off locks people out of the second factor.
- The database stores timestamps with their time zone, and the application compares instants, so the server's time zone does not change what is stored or when a session expires. The containers, and the database session, run in UTC (checked).
- Backup directories are named in UTC (`20260101T023000Z`). Cron runs in the host's time zone.
- Dates in outgoing mail (invitation and reset expiry) are written in French and always in the `Europe/Paris` time zone, whatever the server's. This is fixed in the code.
- Sessions expire after 2 hours idle or 12 hours in all.

## Troubleshooting

Start with `jalon doctor` and `jalon logs <service>`.

| Symptom                                              | Likely cause and what to do                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The `api` does not start or keeps restarting         | `jalon logs api`. If it names migrations, the database and the image differ (the schema check): the database holds a migration the image does not know (an older image on a newer database: restore a backup taken at this version, or update), or lacks one (run `jalon start`, which applies them). If it names a variable, fix `.env`. `jalon doctor` prints the first migration in question                                                                                                          |
| The site shows "Down for maintenance"                | `web` or `api` is stopped or unhealthy: an update or restore is running (wait), or one of them failed (`jalon status`, `jalon logs api`)                                                                                                                                                                                                                                                                                                                                                                 |
| Nobody can sign in                                   | Valkey down (`jalon doctor`, `jalon logs valkey`). Or `APP_ORIGIN` differs from the address in the browser: state-changing requests are refused when the `Origin` does not match exactly (`jalon doctor` checks it). Or the rate limit: wait 15 minutes                                                                                                                                                                                                                                                  |
| Password accepted, authenticator code gives an error | The encryption key in `.env` is not the one the secrets were sealed with (`jalon doctor`, `Secrets`). Put the right key back. Or the server clock is off by more than 30 seconds                                                                                                                                                                                                                                                                                                                         |
| Everybody is blocked at once after a proxy change    | `TRUSTED_PROXY_HOPS` too low behind another proxy: every request looks like one address and the per-address limit is hit. Set 2 behind one TLS terminator, and make that proxy send `X-Forwarded-For`                                                                                                                                                                                                                                                                                                    |
| A person cannot sign in; others can                  | Per-account lockout (wait), a deactivated account, or lost factors (`jalon admin-reset`)                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Co-editing does not connect behind another proxy     | The connection is a WebSocket upgrade on `/collab`. The proxy must: pass `GET /collab` with its `Upgrade` and `Connection` headers; keep the path as is; forward the `Origin` header unchanged (it must equal `APP_ORIGIN`) and the `Cookie` header; forward `X-Forwarded-For`; not buffer the connection; and keep idle connections open for several minutes (many proxies close at 60 seconds). Without these the connection is refused or dropped. The settings of a given proxy were not tested here |
| Webhooks are not delivered                           | List the deliveries: `GET /api/projects/:projectId/webhooks/:webhookId/deliveries` (state, attempts, response status, error code; see [`webhooks.md`](webhooks.md)). The host must be on the allowlist and, in production, `https`; a private address needs `OUTBOUND_ALLOW_PRIVATE_NETWORKS=true`. A webhook is disabled after `WEBHOOK_DISABLE_AFTER` (20) consecutive abandoned deliveries: enable it again. An error code `internal` on every delivery points to the encryption key                  |
| GitLab events stopped arriving or are dead           | See [`gitlab.md`](gitlab.md): list dead events (`GET .../gitlab/events/dead`) and replay them, or reconcile the link. Check that GitLab can reach `APP_ORIGIN/hooks/gitlab/<link id>`, that the connection token has not expired, and the encryption key                                                                                                                                                                                                                                                 |
| Mail is not sent                                     | See [Email](#email)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `jalon backup` fails                                 | The stack must be running (`jalon status`), and there must be room on the disk. Nothing is left behind: a failed backup removes its directory                                                                                                                                                                                                                                                                                                                                                            |
| The disk is full                                     | `jalon doctor` (`Size`, `Disk`). Delete old backups (see [Retention](#retention)), prune Docker logs, then look at the largest tables (see [Disk and database growth](#disk-and-database-growth)). A full disk stops PostgreSQL and Valkey writes                                                                                                                                                                                                                                                        |
| The certificate is not obtained or not renewed       | `jalon logs proxy`. The host name must resolve to this machine and ports 80 and 443 must reach it from the internet                                                                                                                                                                                                                                                                                                                                                                                      |
| An import dies halfway                               | See [`migrating-from-atlassian.md`](migrating-from-atlassian.md). Run it again: nothing is duplicated                                                                                                                                                                                                                                                                                                                                                                                                    |

## Sizing

What has been measured, and nothing more:

- An idle stack with one signed-in administrator, one project, one ticket and one page used about 117 MB for the `api`, 29 MB for `postgres`, 18 MB for the proxy, 10 MB for `web` and 8 MB for `valkey` (`docker stats`, source build, 16 GB host). A freshly migrated database is about 11 MB.
- The restore drill of that near-empty backup took 22 to 29 seconds.

What has **not** been measured: any load, any number of simultaneous users, any large database, the time to restore a large one, the time of an import of a real Jira or Confluence site, the memory of the API under co-editing, and the growth of the database per ticket, per page or per user. No resource limit is set in `compose.yaml`. Do not size from this guide. Size a first instance generously, watch `jalon doctor` and `docker stats` for a few weeks, and rehearse a restore.

What the configuration bounds, from [`configuration.md`](configuration.md): at most 200 pages open for editing at once (`COLLAB_MAX_OPEN_DOCUMENTS`), each costing about eleven times its stored size in memory, at most 8 MiB per page document, 25 MB per attachment, 100 unlabelled versions per page.

The stack has one `api`, one `postgres` and one `valkey`. See [Limits](#limits).

## Limits

Jalon does not do the following today. Do not plan on it.

- **No encryption key rotation.** One key, no key identifier, no re-encryption command.
- **No high availability.** One instance of each service on one machine. A failure of the machine or of Docker is an outage until you restore. There is no replication of the database, no second `api`, and no support for several `api` processes behind a balancer.
- **No point-in-time recovery.** A backup is a dump taken at one moment. Everything written since the last backup is lost on a restore. The most recent backup bounds your data loss, so schedule accordingly.
- **No incremental backups.** Each is a full dump and a full copy of the attachments.
- **No backup of `.env`, of Valkey or of certificates by `jalon backup`.**
- **No endpoint for external health checks** that reaches the database and Valkey (see [Health and monitoring](#health-and-monitoring)).
- **No pruning of the audit log, and no caller for the removal of read notifications or the purge of archived pages** (see [Disk and database growth](#disk-and-database-growth)).
- **No downgrade command.** Going back is a restore.
- **No built-in log rotation, metrics endpoint or alerting.**
- **No object storage for attachments.** They are files on a Docker volume.
- **Interface and mail in French only.**
