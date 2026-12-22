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

The proxy publishes `JALON_HTTP_PORT` (80) and `JALON_HTTPS_PORT` (443) on `JALON_BIND_ADDRESS`. Nothing else is published. The proxy sends `/api`, `/hooks`, `/collab` and exactly three discovery documents, `/.well-known/oauth-protected-resource/api/mcp`, `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server`, to the `api`, and everything else to `web` (which answers 404 for any other `/.well-known` path). The documents let an AI assistant find how a person signs in to connect it, once `MCP_PERSONAL_ENABLED=true` (see [`mcp.md`](mcp.md)); behind your own reverse proxy, route those three exact paths to the API as well. All services except `proxy-init` and `migrate` restart on their own (`restart: unless-stopped`), so the stack comes back after a reboot as long as the Docker daemon starts at boot.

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
| `attachments`   | `api`, at `/var/lib/jalon/attachments` | One file per ticket attachment, page attachment and profile picture |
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

The key seals five kinds of secret in the database with AES-256-GCM (the code is `apps/api/src/crypto/`; each sealed value is `v1.` followed by a nonce, a tag and the ciphertext):

| Sealed secret                           | Where                              | When the key is wrong or lost                                                                                              |
| --------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Authenticator-app (TOTP) secrets        | `totp_credential.secret_encrypted` | The password step still works; the authenticator step answers a server error (HTTP 500). Verified.                         |
| Webhook signing secrets                 | `webhook.secret_sealed`            | Every delivery of that webhook fails with the code `internal` and is retried, then abandoned (see `WEBHOOK_DISABLE_AFTER`) |
| GitLab connection tokens                | `gitlab_connection.token_sealed`   | Jalon cannot call GitLab for that connection                                                                               |
| GitLab link secrets (incoming webhooks) | `gitlab_link.hook_secret_sealed`   | Every event GitLab sends for that link answers a server error                                                              |
| Secret instance settings                | `instance_setting.sealed`          | The outgoing mail password and the GitLab sign-in client secret stored in the administration settings cannot be read       |

One more use of the key is not in the table: while a person replaces their authenticator app, the new secret waits for its confirmation in Valkey, sealed, for ten minutes. Nothing durable depends on it.

The list of sealed places is a registry in the code (`apps/api/src/crypto/sealed-registry.ts`), and a test fails when a `*_sealed` or `*_encrypted` column, a column named `sealed`, or a call that seals a value is missing from it. `jalon secrets-rotate --check` and the key rotation below read that registry, so they cover every place.

Everything else keeps working. Passwords are stored as argon2id hashes. Session identifiers, API tokens, invitation tokens and recovery codes are stored as SHA-256 hashes. Passkeys hold only public keys. None of them depend on the key.

If the key is lost for good:

1. Generate a new one: `openssl rand -base64 32`. Put it in `.env` as `APP_ENCRYPTION_KEY` and run `jalon restart`.
2. People with a passkey or recovery codes can still sign in. For the others, run `jalon admin-reset <email>` (see [Recovering access](#recovering-access)): it discards their old second factors and lets them enrol again.
3. Rotate the secret of every webhook (`POST /api/projects/:projectId/webhooks/:webhookId/rotate-secret`) and give the new one to its receiver.
4. Re-enter the token of every GitLab connection, and re-create every GitLab link (see [`gitlab.md`](gitlab.md)). Re-enter the secret instance settings (mail password, GitLab sign-in client secret) in the administration. This step was not run.

`jalon doctor` and the restore drill open every sealed secret with the keys in `.env` and report any that fail, without printing them. To change the key on purpose, without losing anything, see [Rotating the encryption key](#rotating-the-encryption-key).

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

1. Install the same version on the new machine. For a release, `./install.sh --version X.Y.Z` with `X.Y.Z` read from the `version` file of the backup; from source, a checkout of that version. The installer needs `--host`; the first-run address it prints is discarded by the restore, which brings back the administrators of the backup.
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

### The monitoring endpoint

`GET /api/monitoring/health` is the one route meant for an uptime checker outside the host. It is closed by default:

- Without `MONITORING_TOKEN` in `.env` the route answers 404 to everybody, with or without a token. `install.sh` writes a random 64-character token on a new installation. An installation made before this existed has the line empty or absent: put a long random value there (`openssl rand -hex 32`, at least 32 characters) and run `jalon restart`.
- With it, the request must carry `Authorization: Bearer <token>`. A missing or wrong token answers 401 with no detail. The comparison is done in constant time.
- At most 60 requests a minute per client address; beyond that, 429 until the minute ends. Behind another proxy the address is the one `TRUSTED_PROXY_HOPS` selects, so set it right (see [Troubleshooting](#troubleshooting)).

`jalon monitoring-url` prints the address and a ready `curl` line (it contains the token: do not paste it where others read it):

```bash
/opt/jalon/jalon monitoring-url
```

The answer is only states, with no version, host name, count or error text:

```json
{
  "status": "ok",
  "checks": {
    "database": "ok",
    "valkey": "ok",
    "migrations": "ok",
    "mail": "ok",
    "storage": "ok",
    "queues": "ok"
  }
}
```

| Check        | `ok`                                                                    | `warn`                                                                                          | `fail`                                                                                                       |
| ------------ | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `database`   | A query answers                                                         |                                                                                                 | No answer within 2 seconds                                                                                   |
| `valkey`     | It answers a ping                                                       |                                                                                                 | No answer within 2 seconds                                                                                   |
| `migrations` | The database holds exactly the migrations the image carries             |                                                                                                 | It holds one the image lacks or lacks one the image carries                                                  |
| `mail`       | The configured mail server accepts a connection (nothing is sent to it) | No mail server is set, neither `SMTP_URL` nor the administration settings                       | The server does not accept a connection within 2 seconds                                                     |
| `storage`    | The attachments folder is writable and has 1 GiB or more free           | Less than 1 GiB free                                                                            | The folder, or its parent when it does not exist yet, is not writable                                        |
| `queues`     | No dead or stuck item                                                   | More than 50 abandoned webhook deliveries and GitLab events together, or any item that is stuck | More than 10 stuck items. Stuck: pending for 15 minutes past its due time, or being processed for 30 minutes |

`status` is `down` when `database`, `valkey` or `migrations` is `fail`, `ok` when every check is `ok`, and `degraded` otherwise. The HTTP status is 200 for `ok` and `degraded`, and 503 for `down`. The checks run together and each is cut off after 2 seconds, so a slow dependency makes its check `fail` and the answer still comes back in about that time. The answer is never cached (`Cache-Control: no-store`).

Setting up an uptime checker (any service that can send a header and match text):

| Setting  | Value                                                                                               |
| -------- | --------------------------------------------------------------------------------------------------- |
| URL      | `https://jalon.example.com/api/monitoring/health`                                                   |
| Method   | `GET`                                                                                               |
| Header   | `Authorization: Bearer <MONITORING_TOKEN>`                                                          |
| Expect   | HTTP status 200. To be told about `degraded` too, also require the text `"status":"ok"` in the body |
| Interval | 1 minute or more (the limit is 60 a minute per address)                                             |

Or from cron on any machine, alerting on a non-zero exit status or on anything but `ok`:

```bash
curl -fsS --max-time 10 -H "Authorization: Bearer $TOKEN" https://jalon.example.com/api/monitoring/health \
  | grep -q '"status":"ok"' || echo "Jalon is degraded or down" | mail -s "Jalon" ops@example.com
```

`-f` makes curl fail on 401, 404, 429 and 503, so a wrong token, an unset variable and a down instance all alert. The `curl` and `grep` part was run against a production-mode stack (answer `degraded` there because no mail server was set); the `mail` command and the settings of an uptime service were not. The 404 of an unset token, the 429 limit and the 503 for each failing dependency are covered by the API tests (`apps/api/test/api/monitoring.test.ts`), not by a run on a stack.

### Other checks, without the token

Three more ways, from the strongest check to the weakest. All were run.

1. **On the server, through Docker.** This calls `/healthz` from inside the container and exits 0 or non-zero:

   ```bash
   cd /opt/jalon && docker compose exec -T api wget -q -O /dev/null http://127.0.0.1:3000/healthz
   ```

   Run it from cron, from your monitoring agent (Nagios, Zabbix, Prometheus's `node_exporter` textfile collector) or from a heartbeat job that calls an external service only when it succeeds.

2. **`jalon doctor`.** It does the same and much more, and exits 1 when a check fails (see [The doctor](#the-doctor)). Run it from cron or an agent and alert on the exit status.

3. **A request through the proxy.** `GET /api/auth/methods` needs no sign-in, returns 200 and `{"password":true,"gitlab":false}`, and crosses the proxy and the API. An uptime service outside your network can poll it to see that the site answers, and its certificate is checked by the service. It does not touch the database, so it cannot tell you the database is down.

For a check that reaches the database and Valkey from outside, use the monitoring endpoint below.

Also watch, from outside: the certificate expiry date, the free disk space on the server, and the age of the last backup (`jalon doctor` reports the last two).

### The doctor

```bash
/opt/jalon/jalon doctor
```

It changes nothing. It prints one line per check, `OK`, `WARN` (works, but needs attention) or `FAIL` (broken or about to break), each problem with what to do, then a count. It exits 1 when any check fails; warnings do not change the exit status.

| Check        | Reports                                                                                                                                                                                                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Services     | Each of `proxy`, `web`, `api`, `postgres`, `valkey` is running and healthy                                                                                                                                                                                                                                    |
| Version      | The installed version and kind (`release` or `source`), and whether the `api` and `web` containers run the images `.env` names (a mismatch is a warning: `jalon start` recreates them)                                                                                                                        |
| Health       | `/healthz` answers ok from inside the `api` container                                                                                                                                                                                                                                                         |
| Migrations   | The database holds exactly the migrations the `api` image carries (read from the image, not from the running `api`). A difference is a failure with the first name                                                                                                                                            |
| Secrets      | The configured keys open every stored sealed secret. A warning while `APP_ENCRYPTION_KEY_PREVIOUS` is set or a value still opens only with it (see [Rotating the encryption key](#rotating-the-encryption-key))                                                                                               |
| Event outbox | How many changes were set aside after repeated failures to reach the webhooks (a warning with the count, never the content), and how many have waited more than 10 minutes (a warning). See [The event outbox](#the-event-outbox)                                                                             |
| Maintenance  | Each scheduled job has succeeded within three of its own periods (a warning otherwise, with the job and its last error code; see [Scheduled maintenance](#scheduled-maintenance))                                                                                                                             |
| Monitoring   | `MONITORING_TOKEN` is set (a warning when empty: the endpoint then answers 404)                                                                                                                                                                                                                               |
| MCP server   | Whether `MCP_ENABLED` and `MCP_PERSONAL_ENABLED` are on (assistant sign-in is off unless set to `true`), and which `https` return hosts are allowed. With assistant sign-in on, the three discovery documents are fetched through the bundled proxy: a failure means the proxy does not route them to the API |
| Attachments  | Every attachment row has its file on the volume with the recorded size (SHA-256 is left to the drill, because it reads every file)                                                                                                                                                                            |
| Valkey       | The append-only file is on and its last write succeeded                                                                                                                                                                                                                                                       |
| Mail         | `SMTP_URL` is set (a warning when empty)                                                                                                                                                                                                                                                                      |
| Origin       | `APP_ORIGIN` equals what the proxy settings imply: `https://<host>[:port]` for a public name, `http://<host>[:port]` for a trial, `https://<host>` behind another TLS terminator                                                                                                                              |
| Proxy        | A request for `/api/auth/methods` through the bundled proxy, from this machine, reaches the API. For a public name it uses the real host name and certificate                                                                                                                                                 |
| TLS          | With a public host name: days left on the certificate the proxy serves (a warning under 14 days, a failure when expired). Not applicable on plain HTTP                                                                                                                                                        |
| Disk         | Free space where Docker keeps its data and where the backups go (a warning under 5 GiB or 85% used, a failure under 1 GiB or 95% used)                                                                                                                                                                        |
| Size         | Database, attachments and backups sizes, for planning                                                                                                                                                                                                                                                         |
| Backup       | Age of the newest directory in `backups/` (a warning after 48 hours, or none; set `JALON_BACKUP_MAX_AGE_HOURS` in the calling shell to change the limit)                                                                                                                                                      |
| Secrets file | `.env` is mode 600                                                                                                                                                                                                                                                                                            |

The public-name probe, the TLS expiry reading and the "behind another proxy" origin rule are in the script but were not run: the proof stack serves plain HTTP on `localhost`, so those lines printed "not applicable" or took the plain-HTTP branch. The failure paths of the Valkey, secret and service checks were run (a stopped Valkey, a wrong key).

## Disk and database growth

Nothing in Jalon needs routine database maintenance beyond PostgreSQL's own autovacuum. What grows, and what trims itself:

| What                            | Grows with                                                         | Trimmed by                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Attachments (ticket and page)   | Uploads, up to `ATTACHMENT_MAX_BYTES` (25 MB) each                 | Deleting the attachment removes its file. Nothing else                                                                                                                                                                                                                                                                                     |
| Page versions                   | Edits of pages                                                     | Per page, the oldest unlabelled versions beyond `PAGE_VERSION_MAX` (100) are deleted when a new one is saved. Labelled versions are never deleted. A version holds the full document state, so a long page with 100 versions is about 100 times its size                                                                                   |
| Webhook deliveries              | Events of projects that have webhooks                              | Deliveries that are `done`, `dead` or `skipped` are deleted 14 days after they finished, checked hourly. Pending ones are kept                                                                                                                                                                                                             |
| Event outbox                    | Changes in projects (every ticket, page, sprint or version change) | Rows handed to the webhooks are deleted 3 days after they were handed over, by the hourly job `outbox.prune-processed`. Rows still waiting are kept, and so are rows set aside after 10 failed attempts (counted by `jalon doctor`; they hold identifiers and names only). A row is about 0.5 KB, and an edited page adds one row per save |
| GitLab events                   | Events from linked GitLab projects                                 | `done` events are deleted 14 days after processing, checked hourly. `dead` events are kept until replayed; `pending` ones until processed                                                                                                                                                                                                  |
| Audit log                       | Every administrative or security-relevant action                   | **Nothing, on purpose.** The table is append-only: a database trigger refuses `UPDATE` and `DELETE`. It grows for the life of the instance (see below)                                                                                                                                                                                     |
| Ticket history, comments, pages | Use                                                                | Nothing                                                                                                                                                                                                                                                                                                                                    |
| Notifications                   | Use                                                                | Read notifications older than 90 days are deleted by the maintenance job `notifications.prune-read` (see [Scheduled maintenance](#scheduled-maintenance))                                                                                                                                                                                  |
| Archived pages                  | Archiving pages                                                    | A page archived for more than 30 days is deleted with its sub-pages and its attachment files by the job `pages.purge-archived`                                                                                                                                                                                                             |
| Sessions, rate limits, caches   | Sign-ins                                                           | They expire in Valkey (see below)                                                                                                                                                                                                                                                                                                          |
| API idempotency records         | `Idempotency-Key` use of API tokens                                | Records older than 24 hours are removed when the same token next writes, and by the hourly job `api.prune-idempotency` for every token                                                                                                                                                                                                     |
| Assistant connections           | People connecting AI assistants to the MCP server                  | The hourly job `oauth.purge` deletes expired access tokens, revoked or expired connections with their tokens, their idempotency records older than 24 hours, and registered clients without a connection that were never used for 24 hours or not used for 90 days. Pending sign-in requests and authorization codes expire in Valkey      |
| Backups                         | Your schedule                                                      | You (see [Retention](#retention))                                                                                                                                                                                                                                                                                                          |
| Docker logs                     | Time                                                               | The daemon's rotation settings, if you set them                                                                                                                                                                                                                                                                                            |

Measure rather than guess: `jalon doctor` prints the size of the database, the attachments and the backups. To see where the database grows:

```bash
cd /opt/jalon && docker compose exec -T postgres psql -U jalon -d jalon -c \
  "SELECT relname, pg_size_pretty(pg_total_relation_size(oid)) FROM pg_class WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace ORDER BY pg_total_relation_size(oid) DESC LIMIT 10"
```

### The audit log

One row per audited action (sign-ins, administration, grants, imports). It is not pruned and no retention setting exists: the trigger `audit_event_append_only` rejects every `UPDATE` and `DELETE` of a row, so a retention job could only work by disabling or replacing that trigger, which would turn an append-only record into one an administrator can edit. That is a decision for you, not a default. The growth has not been measured on a real instance; the size of the table is in the query above (`audit_event`) and `jalon doctor` prints the size of the whole database. Backups carry the table. If it ever has to shrink, do it offline, from a restored copy, and keep the original.

## Scheduled maintenance

The API process runs one scheduler that carries out the cleanups below. It starts 30 seconds after the API and looks for due jobs every minute; it stops with the API. It needs nothing configured.

| Job                           | Every  | Does                                                                                                                                                      |
| ----------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pages.purge-archived`        | 24 h   | Pages archived more than 30 days ago, sub-pages first, with their attachment files                                                                        |
| `issues.auto-archive`         | 24 h   | Tickets finished for longer than the delay their project chose (7, 14, 30 or 90 days; see below), 200 per transaction and 5 transactions per project      |
| `automation.scheduled`        | 1 h    | The automation rules triggered by time ("sans changement depuis", "échéance"), 50 tickets per rule and 500 per run (see [`automation.md`](automation.md)) |
| `automation.prune-runs`       | 24 h   | Automation run log entries older than 30 days, and beyond the 200 most recent of each rule                                                                |
| `recurrence.run`              | 1 min  | Creates the tickets of due recurrences, 100 recurrences and 5 minutes per run (see [`recurring-tickets.md`](recurring-tickets.md))                        |
| `recurrence.prune-runs`       | 24 h   | Recurrence log entries beyond the 50 most recent of each recurrence                                                                                       |
| `mail.inbound`                | 1 min  | Reads the incoming email mailbox when it is on and its interval has passed, 20 messages per run (see [`inbound-mail.md`](inbound-mail.md))                |
| `mail.inbound-prune`          | 24 h   | Incoming email log entries and message fingerprints older than 30 days                                                                                    |
| `notifications.prune-read`    | 24 h   | Notifications read more than 90 days ago                                                                                                                  |
| `notifications.send-digests`  | 30 min | The daily digest mail of people who chose it, sent at 08:00 in the instance time zone (see [`account.md`](account.md))                                    |
| `outbox.prune-processed`      | 1 h    | Event outbox rows handed to the webhooks more than 3 days ago (see [Event outbox](#the-event-outbox))                                                     |
| `account.purge-email-changes` | 1 h    | Pending email address changes whose link has expired                                                                                                      |
| `api.prune-idempotency`       | 1 h    | Idempotency records of API tokens older than 24 hours                                                                                                     |
| `oauth.purge`                 | 1 h    | Expired assistant access tokens, revoked or expired assistant connections, their old idempotency records, and stale registered clients                    |

How it behaves:

- **One run at a time.** Each job takes a lock in Valkey (`jalon:maintenance:<job>`, released at the end, expiring after 15 minutes), so two API processes never run the same job together.
- **Bounded.** A job deletes at most 500 rows per transaction and at most 20 transactions per run; what is left waits for the next run.
- **Failures** are logged as `Maintenance job <name> failed (internal)` with no detail and retried 5 minutes later.
- **Record.** The table `maintenance_job_run` holds, per job, the last start, the last end, the last success, the last result, the short code of the last failure, the number of rows deleted and the number of failures in a row.
- **Doctor.** `jalon doctor` warns when a job has not succeeded for three times its period (the first period counts from the day the job was registered).

**Automatic archiving.** `issues.auto-archive` archives, for each project that chose a delay, the tickets that have been in a done status for longer than that delay. A new project starts at 30 days; the projects that existed before archiving was introduced start at "never", so nothing disappears unannounced. The delay is changed in the project settings (workflow) by whoever can manage the workflow. It never touches an epic, a ticket in the active sprint, or a ticket with an unfinished sub-task; sub-tasks are archived with their parent. It sends no notification and writes one audit event, `issue.auto_archive` (the delay and the number of tickets), per project and per run; each ticket gets a history row without an author. Each archived ticket (not the sub-tasks archived with it, as when archiving by hand) also writes an `issue.updated` webhook event with `changedFields: ["archived"]` and `actor: null`, in the same transaction as its batch, so a batch of 200 tickets queues up to 200 events. Archived tickets stay in the database, searchable and counted in reports; they are restored by hand.

Run them by hand, all or one:

```bash
/opt/jalon/jalon maintenance
/opt/jalon/jalon maintenance notifications.prune-read
```

Each prints `<job> : terminée, <n> élément(s) supprimé(s).` (for `issues.auto-archive`, `<n>` is the number of tickets archived), `<job> : échec (<code>), ...` or `<job> : déjà en cours dans un autre processus.`, and the command exits 1 when a job failed.

What is not in the scheduler, and why: the webhook deliveries (14 days after they finish) and the GitLab events (14 days after processing) are pruned by their own workers, which run in the same process; the "page without a reader" flag is recomputed whenever access changes; invitations and access requests are kept as history (administrators list them); sessions and the other short items expire in Valkey; the audit log is never pruned (above).

## The event outbox

Every change that can produce a webhook (ticket, comment, page, sprint and version changes) writes a row to `domain_event_outbox` in the same transaction as the change. A dispatcher in the API process hands each row to the webhooks, in the order of writing per project, and marks it done; it starts with the API, polls every 2 seconds, and takes up on start-up what a stopped process left behind. A row whose hand-over fails is retried after 5 seconds, then twice as long each time up to 10 minutes; after 10 attempts it is **set aside** (`parked_at`, with the code `listener_failed` in `last_error`) and the later rows of its project go on. Nothing is sent to a webhook for a row set aside.

If `jalon doctor` reports rows set aside:

1. `jalon logs api` for `Outbox row <id> failed`: the log never holds the content. The usual causes are a database error or a bug in the version you run.
2. After fixing the cause, queue the rows again: `UPDATE domain_event_outbox SET parked_at = NULL, attempts = 0, next_attempt_at = now() WHERE parked_at IS NOT NULL AND processed_at IS NULL;` through `docker compose exec postgres psql -U jalon -d jalon`. The delivery ids derive from the row, so a row that had already queued some of its deliveries does not queue them twice.
3. Or leave them: they are small, they do not block anything, and nothing prunes them.

The table holds identifiers, keys and names, never a content body, a secret or an email address. See [`webhooks.md`](webhooks.md#what-is-guaranteed) for the guarantee a receiver gets.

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
| `APP_ENCRYPTION_KEY`         | `.env`               | `jalon secrets-rotate`, with no downtime. See [Rotating the encryption key](#rotating-the-encryption-key)                                                       |
| `MONITORING_TOKEN`           | `.env`               | Put a new random value in `.env`, `jalon restart`, and update the uptime checker                                                                                |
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

### Rotating the encryption key

Changing `APP_ENCRYPTION_KEY` for good, without losing a secret and without stopping the service.

How it works: the API accepts a value sealed with either the current key (`APP_ENCRYPTION_KEY`) or the previous one (`APP_ENCRYPTION_KEY_PREVIOUS`), trying the current one first, and always seals with the current one. `jalon secrets-rotate` then reads every sealed place (the list is in [What is lost if `APP_ENCRYPTION_KEY` is lost](#what-is-lost-if-app_encryption_key-is-lost)), and rewrites each value that only the previous key opens, 200 rows per transaction, locking those rows. A value that the current key opens is left alone, a value that no key opens is never touched.

1. Take and verify a backup (`jalon backup`, `jalon backup verify <directory>`), and keep a copy of the current `.env` outside the server.
2. Generate the new key: `openssl rand -base64 32`.
3. In `.env`, put the new key in `APP_ENCRYPTION_KEY` and the old one in `APP_ENCRYPTION_KEY_PREVIOUS`, then `jalon restart`. Everything keeps working: values sealed with the old key are still read.
4. Look before writing: `jalon secrets-rotate --check` prints, per place, how many values the current key opens, how many only the previous one opens and how many nothing opens, writes nothing, and exits 1 while some value is not on the current key.
5. Rotate: `jalon secrets-rotate`. It prints the same counts, with the rewritten values in place of the "previous" ones, then `Terminé : tout s'ouvre avec la clé actuelle seule. Retirez APP_ENCRYPTION_KEY_PREVIOUS.` and exits 0. It reads everything again at the end and refuses to finish (exit 1, `Inachevé : ...`) while any value opens only with the previous key or with no key. It is safe to run again, and safe to interrupt: each batch is its own transaction, so a stopped run leaves a mix of old and new values that both keys open, and the next run does the rest.
6. Remove `APP_ENCRYPTION_KEY_PREVIOUS` from `.env`, `jalon restart`, then `jalon doctor`: the `Secrets` line must say that the key opens all stored secrets. From here the old key opens nothing.
7. Store the new key where the old one was kept (see [What to back up](#what-to-back-up)). Backups taken before step 5 are sealed with the old key: to restore one, put the old key back as `APP_ENCRYPTION_KEY`, or as the previous key and run `jalon secrets-rotate` after the restore.

While `APP_ENCRYPTION_KEY_PREVIOUS` is set, `jalon doctor` warns. If `jalon secrets-rotate` reports values that no key opens, the previous key in `.env` is not the one they were sealed with: nothing was destroyed, put the right key there and run it again. A rotation does not touch Valkey: a replacement authenticator secret waiting for its confirmation (ten minutes at most) may have to be redone.

Passwords, session identifiers, API tokens and passkeys do not depend on the key and are not touched.

## First run

A new installation is not set up until its first administrator is activated. The installer prints the first-run address (`https://<host>/installation#<token>`); `jalon setup-link` prints a fresh one and invalidates the previous one. The secret in the address lives 24 hours, is stored only as a hash, and the setup routes answer `404` to anyone without it. The details, and the unattended `--admin-email` path, are in [`install.md`](install.md#the-first-run-screen-and-its-setup-link).

While the instance is not set up, every address of the application except the first-run screen and invitation links shows a neutral "instance not configured" page. Once an administrator exists the first-run routes are gone for good: deleting or deactivating administrators later does not reopen them (the setup completion is recorded in the database). If the log says `Instance non installée`, nobody generated a setup secret: run `jalon setup-link`.

## Instance settings

Administration > **Paramètres de l'instance** (key `instance.settings.manage`, held by the instance administrator role) sets what used to need `.env`: the instance name, the default time zone and date format (interface and mail), the default language (new accounts, invitations, sign-in screens), the outgoing mail server, and single sign-on through an OpenID Connect provider. Changes apply at once, without a restart.

- **Precedence.** An environment variable, when present, wins and locks that setting in the screen ("Défini par la configuration du serveur"); otherwise the value saved in the interface; otherwise the default. `SMTP_URL` locks the whole mail server (host, port, security, account, password), `MAIL_FROM` the sender, `OIDC_ISSUER` the three single sign-on values. Empty variables count as absent.
- **Secrets** (the mail password, the single sign-on client secret) are encrypted with `APP_ENCRYPTION_KEY` and never returned: the screen only says whether one is set, and since when. Without a key, saving a secret is refused. `jalon secrets-rotate` re-seals them with the other stored secrets.
- **Tests.** "Envoyer un message d'essai" sends to your own address and "Tester la configuration" reads the provider's discovery document. Both report only a class of result (delivered, unreachable, refused address, timeout, ...), never a server banner or a response. A server or issuer saved in the interface goes through the outbound address policy: in production a private, loopback or link-local address is refused unless `OUTBOUND_ALLOW_PRIVATE_NETWORKS=true`, and an issuer must be `https`. An issuer set by `OIDC_ISSUER` is the operator's own and is not restricted that way.
- **Read only.** The public address (`APP_ORIGIN`), session lifetimes, rate limits, collaboration limits and the attachment size stay environment-only; the screen lists them with their current values, and warns when the browser's address is not the public address.
- Every change is recorded in the audit log (`settings.update`: the section, the keys, the non-secret values and whether a secret was set or cleared, never a secret).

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

Mail is optional. Without a mail server (neither `SMTP_URL` nor one saved in Administration > Paramètres de l'instance), Jalon sends nothing, logs a warning (`Aucun serveur de courrier n'est réglé : courriel non envoyé.`) and shows invitation and reset links only to the person who creates them.

To check that it works:

1. Set the server in Administration > Paramètres de l'instance (the "Envoyer un message d'essai" button then sends a test message to you), or set `SMTP_URL` (for example `smtp://smtp.example.com:587`) and `MAIL_FROM` in `.env` and run `jalon restart`.
2. Run `jalon doctor`: the `Mail` line must be `OK`.
3. Send a real message: `jalon admin-reset <your address>` on a throwaway account, or invite a colleague. The command prints `Courriel : envoyé.` when the mail server accepted the message, and `Courriel : non envoyé (lien à transmettre à la main).` when it did not. The `api` log then holds the reason (`Envoi du courriel impossible : ...`).

"Accepted" means the SMTP server took the message. Delivery to the inbox is up to that server, its SPF and DKIM records for the domain in `MAIL_FROM`, and the recipient. A mail failure never fails the operation that triggered it. Mail was not tested against a real server in this proof; the not-sent path was run (no `SMTP_URL`).

## Time and time zone

- Run an NTP client on the host. Authenticator codes are valid for the current 30-second step and one step either side, so a clock that is more than about 30 seconds off locks people out of the second factor.
- The database stores timestamps with their time zone, and the application compares instants, so the server's time zone does not change what is stored or when a session expires. The containers, and the database session, run in UTC (checked).
- Backup directories are named in UTC (`20260101T023000Z`). Cron runs in the host's time zone.
- Dates in outgoing mail (invitation and reset expiry) are written in the recipient's language (the instance default language for an invitation) in the instance time zone and date format (`Europe/Paris` and the long format until changed in Administration > Paramètres de l'instance), whatever the server's. The interface uses the same time zone by default.
- Sessions expire after 2 hours idle or 12 hours in all.

## Troubleshooting

Start with `jalon doctor` and `jalon logs <service>`.

| Symptom                                              | Likely cause and what to do                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The `api` does not start or keeps restarting         | `jalon logs api`. If it names migrations, the database and the image differ (the schema check): the database holds a migration the image does not know (an older image on a newer database: restore a backup taken at this version, or update), or lacks one (run `jalon start`, which applies them). If it names a variable, fix `.env`. `jalon doctor` prints the first migration in question                                                                                                                                                                                                                                         |
| The site shows "Down for maintenance"                | `web` or `api` is stopped or unhealthy: an update or restore is running (wait), or one of them failed (`jalon status`, `jalon logs api`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Nobody can sign in                                   | Valkey down (`jalon doctor`, `jalon logs valkey`). Or `APP_ORIGIN` differs from the address in the browser: state-changing requests are refused when the `Origin` does not match exactly (`jalon doctor` checks it). Or the rate limit: wait 15 minutes                                                                                                                                                                                                                                                                                                                                                                                 |
| Password accepted, authenticator code gives an error | The encryption key in `.env` is not the one the secrets were sealed with (`jalon doctor`, `Secrets`). Put the right key back. Or the server clock is off by more than 30 seconds                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Everybody is blocked at once after a proxy change    | `TRUSTED_PROXY_HOPS` too low behind another proxy: every request looks like one address and the per-address limit is hit. Set 2 behind one TLS terminator, and make that proxy send `X-Forwarded-For`                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| A person cannot sign in; others can                  | Per-account lockout (wait), a deactivated account, or lost factors (`jalon admin-reset`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Co-editing does not connect behind another proxy     | The connection is a WebSocket upgrade on `/collab`. The proxy must: pass `GET /collab` with its `Upgrade` and `Connection` headers; keep the path as is; forward the `Origin` header unchanged (it must equal `APP_ORIGIN`) and the `Cookie` header; forward `X-Forwarded-For`; not buffer the connection; and keep idle connections open for several minutes (many proxies close at 60 seconds). Without these the connection is refused or dropped. The settings of a given proxy were not tested here                                                                                                                                |
| Webhooks are not delivered                           | List the deliveries: `GET /api/projects/:projectId/webhooks/:webhookId/deliveries` (state, attempts, response status, error code; see [`webhooks.md`](webhooks.md)). The host must be on the allowlist and, in production, `https`; a private address needs `OUTBOUND_ALLOW_PRIVATE_NETWORKS=true`. A webhook is disabled after `WEBHOOK_DISABLE_AFTER` (20) consecutive abandoned deliveries: enable it again. An error code `tls` means the certificate of the receiver is refused (unknown authority, expired, or another name): see [TLS](webhooks.md#tls). An error code `internal` on every delivery points to the encryption key |
| GitLab events stopped arriving or are dead           | See [`gitlab.md`](gitlab.md): list dead events (`GET .../gitlab/events/dead`) and replay them, or reconcile the link. Check that GitLab can reach `APP_ORIGIN/hooks/gitlab/<link id>`, that the connection token has not expired, and the encryption key                                                                                                                                                                                                                                                                                                                                                                                |
| Mail is not sent                                     | See [Email](#email)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `jalon backup` fails                                 | The stack must be running (`jalon status`), and there must be room on the disk. Nothing is left behind: a failed backup removes its directory                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| The disk is full                                     | `jalon doctor` (`Size`, `Disk`). Delete old backups (see [Retention](#retention)), prune Docker logs, then look at the largest tables (see [Disk and database growth](#disk-and-database-growth)). A full disk stops PostgreSQL and Valkey writes                                                                                                                                                                                                                                                                                                                                                                                       |
| The certificate is not obtained or not renewed       | `jalon logs proxy`. The host name must resolve to this machine and ports 80 and 443 must reach it from the internet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| An import dies halfway                               | See [`migrating-from-atlassian.md`](migrating-from-atlassian.md). Run it again: nothing is duplicated                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

## Sizing

What has been measured, and nothing more:

- An idle stack with one signed-in administrator, one project, one ticket and one page used about 117 MB for the `api`, 29 MB for `postgres`, 18 MB for the proxy, 10 MB for `web` and 8 MB for `valkey` (`docker stats`, source build, 16 GB host). A freshly migrated database is about 11 MB.
- The restore drill of that near-empty backup took 22 to 29 seconds.

What has **not** been measured: any load, any number of simultaneous users, any large database, the time to restore a large one, the time of an import of a real Jira or Confluence site, the memory of the API under co-editing, and the growth of the database per ticket, per page or per user. No resource limit is set in `compose.yaml`. Do not size from this guide. Size a first instance generously, watch `jalon doctor` and `docker stats` for a few weeks, and rehearse a restore.

What the configuration bounds, from [`configuration.md`](configuration.md): at most 200 pages open for editing at once (`COLLAB_MAX_OPEN_DOCUMENTS`), each costing about eleven times its stored size in memory, at most 8 MiB per page document, 25 MB per attachment, 100 unlabelled versions per page.

The stack has one `api`, one `postgres` and one `valkey`. See [Limits](#limits).

## Limits

Jalon does not do the following today. Do not plan on it.

- **No high availability.** One instance of each service on one machine. A failure of the machine or of Docker is an outage until you restore. There is no replication of the database, no second `api`, and no support for several `api` processes behind a balancer.
- **No point-in-time recovery.** A backup is a dump taken at one moment. Everything written since the last backup is lost on a restore. The most recent backup bounds your data loss, so schedule accordingly.
- **No incremental backups.** Each is a full dump and a full copy of the attachments.
- **No backup of `.env`, of Valkey or of certificates by `jalon backup`.**
- **No pruning of the audit log**, by design (see [The audit log](#the-audit-log)).
- **A single scheduler per process, not a job queue.** The maintenance jobs are fixed in the code; their periods and retention times are not settings.
- **Key rotation does not cover backups.** A backup keeps the key it was taken with; keep the old key as long as you may restore from it.
- **No downgrade command.** Going back is a restore.
- **No built-in log rotation, metrics endpoint or alerting.**
- **No object storage for attachments.** They are files on a Docker volume.
- **Two languages.** The interface and mail exist in French and English only; another language is added in the code ([how](translating.md)). Data people type, the seeded workflow and type names, the documentation and logs are not translated.
