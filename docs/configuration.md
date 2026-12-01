# Configuration reference

Most settings live in the `.env` file of the installation directory. The installer writes it; edit it and run `jalon restart` to apply a change. A few can also be set in the browser (Administration > Paramètres de l'instance): the outgoing mail server and sender, and single sign-on. They are marked **optional in the interface** below.

**Precedence.** For those settings an environment variable, when present and non-empty, wins and locks the setting in the interface (shown as "Défini par la configuration du serveur", not editable); otherwise the value saved in the interface; otherwise the default. Secrets saved in the interface are encrypted with `APP_ENCRYPTION_KEY` and never returned. The public address (`APP_ORIGIN`), session lifetimes, rate limits, collaboration limits and the attachment size are environment-only: the interface lists them read-only. [`deploy/env.example`](../deploy/env.example) is the same list as a commented template. The API validates its settings when it starts and refuses to start, naming each faulty variable, when one is missing or malformed.

## Stack

| Variable                 | Default                      | Meaning                                                                                                              |
| ------------------------ | ---------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `COMPOSE_PROJECT_NAME`   | `jalon`                      | Docker Compose project name; prefixes container, network and volume names                                            |
| `JALON_VERSION`          | set by the installer         | Installed version; `jalon update` keeps it current                                                                   |
| `JALON_INSTALL_KIND`     | set by the installer         | `release` (verified images) or `source` (images built from a checkout); decides which update path is allowed         |
| `JALON_API_IMAGE`        | set by the installer         | Image the API and the migration step run: a digest reference for a release, `jalon-api:<version>` for a source build |
| `JALON_WEB_IMAGE`        | set by the installer         | Image of the web application: a digest reference for a release, `jalon-web:<version>` for a source build             |
| `JALON_ATTACHMENTS_PATH` | `/var/lib/jalon/attachments` | Path inside the API container where the `attachments` volume is mounted                                              |

## Reverse proxy (`deploy/compose.yaml`)

| Variable                | Default        | Meaning                                                                                                        |
| ----------------------- | -------------- | -------------------------------------------------------------------------------------------------------------- |
| `JALON_HOST`            | none           | Host name users open: a public name, `localhost` or an IP address                                              |
| `JALON_SITE_ADDRESS`    | none           | What the proxy serves: the host name for HTTPS with automatic certificates, or `:80` for plain HTTP            |
| `JALON_HTTP_PORT`       | `80`           | Host port published for HTTP                                                                                   |
| `JALON_HTTPS_PORT`      | `443`          | Host port published for HTTPS                                                                                  |
| `JALON_BIND_ADDRESS`    | `0.0.0.0`      | Address the published ports are bound to                                                                       |
| `JALON_TRUSTED_PROXIES` | `127.0.0.1/32` | Addresses (CIDR, space separated, or `private_ranges`) of a proxy in front whose `X-Forwarded-For` is believed |

`jalon update` rewrites `JALON_VERSION`, `JALON_API_IMAGE` and `JALON_WEB_IMAGE`; do not edit them by hand. Setting `JALON_WAIT_TIMEOUT` (seconds, default 180) in the shell that runs `jalon update`, `jalon restore` or `jalon start` changes how long the stack gets to become healthy; it is not an `.env` setting.

Only the proxy publishes ports. `/api`, `/hooks` and `/collab` (the page co-editing WebSocket, upgraded by the proxy) go to the API, everything else to the web application; the API's health probe (`/healthz`) is not routed.

## Secrets

| Variable                      | Meaning                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD`           | Database password, generated as hexadecimal so it needs no URL encoding. Required, no default                                                                                                                                                                                                                                           |
| `APP_ENCRYPTION_KEY`          | AES-256 key for stored secrets (second-factor secrets, webhook secrets, GitLab tokens, secret instance settings): 32 random bytes in standard base64, 44 characters ending in `=`. Required in production, no default. Back it up: it cannot be recovered                                                                               |
| `APP_ENCRYPTION_KEY_PREVIOUS` | Only during a key rotation: the key that `APP_ENCRYPTION_KEY` replaced. Values sealed with it are still read, and `jalon secrets-rotate` rewrites them with the current key. Same format; must differ from `APP_ENCRYPTION_KEY`. Remove it once the rotation is done (see [`operations.md`](operations.md#rotating-the-encryption-key)) |
| `MONITORING_TOKEN`            | Bearer token of `GET /api/monitoring/health`, 32 to 200 characters, generated by the installer. Empty: the route answers 404 to everybody (see [`operations.md`](operations.md#the-monitoring-endpoint))                                                                                                                                |

## Application

| Variable                          | Default                                 | Meaning                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `JALON_NODE_ENV`                  | `production`                            | `production` for real use; `development` only for a plain-HTTP trial. Becomes the API's `NODE_ENV`                                                                                                                                                                                                                                                                                                                 |
| `APP_ORIGIN`                      | none                                    | Exact public origin: scheme, host and non-default port, no path and no trailing slash. The only value accepted in the `Origin` header of requests that change state                                                                                                                                                                                                                                                |
| `SESSION_COOKIE_NAME`             | `__Host-jalon_sid`                      | Session cookie name: letters, digits, `_` and `-`, up to 64 characters                                                                                                                                                                                                                                                                                                                                             |
| `PENDING_COOKIE_NAME`             | `__Host-jalon_pending`                  | Name of the cookie of the intermediate sign-in and enrolment step; must differ from the session cookie                                                                                                                                                                                                                                                                                                             |
| `SESSION_COOKIE_SECURE`           | `true`                                  | `true` or `false`; sets the Secure flag of the cookies                                                                                                                                                                                                                                                                                                                                                             |
| `ATTACHMENT_MAX_BYTES`            | `26214400` (25 MB)                      | Largest file accepted as a ticket attachment, in bytes, 1 to 2000000000. A larger upload is refused while it streams, before it is stored                                                                                                                                                                                                                                                                          |
| `TRUSTED_PROXY_HOPS`              | `1`                                     | Number of proxies between the browser and the API, 0 to 10. With n, the client address is the n-th from the right in `X-Forwarded-For`; with 0 it is the socket address. The bundled proxy is one hop, a TLS terminator in front of it a second                                                                                                                                                                    |
| `GITLAB_ALLOW_PRIVATE_NETWORKS`   | unset                                   | Former name of `OUTBOUND_ALLOW_PRIVATE_NETWORKS`, read only when that variable is absent                                                                                                                                                                                                                                                                                                                           |
| `OUTBOUND_ALLOW_PRIVATE_NETWORKS` | `false` in production, `true` otherwise | `true` or `false`. Whether outgoing calls (GitLab connections and webhooks) may reach loopback, link-local or private network addresses (RFC 1918, unique local). Set it to `true` for a self-hosted GitLab or a webhook receiver on a private network. `GITLAB_ALLOW_PRIVATE_NETWORKS` is the former name and is read when this variable is absent; see [`gitlab.md`](gitlab.md) and [`webhooks.md`](webhooks.md) |
| `WEBHOOK_DISABLE_AFTER`           | `20`                                    | Number of consecutive abandoned deliveries after which a webhook is disabled, 1 to 10000                                                                                                                                                                                                                                                                                                                           |
| `MCP_ENABLED`                     | `true`                                  | `true` or `false`. Whether the MCP server answers at `/api/mcp` (see [`mcp.md`](mcp.md)). `false`: the path answers 404 to everybody, with or without a token                                                                                                                                                                                                                                                      |

Production rules enforced by the API: both cookie names start with `__Host-`, `SESSION_COOKIE_SECURE` is `true`, `APP_ENCRYPTION_KEY` is set, and `OIDC_ISSUER`, when set, uses `https://`. A browser only accepts `__Host-` cookies over HTTPS, which is why a plain-HTTP trial runs with `JALON_NODE_ENV=development` and ordinary names (`jalon_sid`, `jalon_pending`, `SESSION_COOKIE_SECURE=false`).

### Page co-editing

Pages are edited in real time over a WebSocket on `/collab`, served by the API process. These limits protect it; the defaults suit a team of a few hundred people.

| Variable                        | Default           | Meaning                                                                                                                                                                            |
| ------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `COLLAB_MAX_UPDATE_BYTES`       | `1048576` (1 MiB) | Largest single update a browser may send, 1024 to 67108864. A larger one closes the connection with code 4413                                                                      |
| `COLLAB_MAX_DOCUMENT_BYTES`     | `8388608` (8 MiB) | Largest state of one page document, 1024 to 268435456. An update that would exceed it is refused and the connection closed with code 4413                                          |
| `COLLAB_MAX_OPEN_DOCUMENTS`     | `200`             | Pages open for editing at the same time, 1 to 10000. Each costs about eleven times its stored size in memory. Beyond the ceiling a connection is closed with code 4429             |
| `COLLAB_MAX_DOCUMENTS_PER_USER` | `20`              | Distinct pages one account may hold open for editing at the same time, 1 to 10000, across all its browser tabs. A further page is refused and its connection closed with code 4429 |
| `COLLAB_STORE_DELAY_MS`         | `3000`            | Delay in milliseconds between the last change and its storage, 50 to 60000. A page is also stored when its last editor leaves and when the API stops                               |
| `COLLAB_UPGRADES_PER_USER`      | `60`              | Connection attempts per minute for one account, 1 to 10000                                                                                                                         |
| `COLLAB_UPGRADES_PER_ADDRESS`   | `240`             | Connection attempts per minute for one client address, 1 to 100000                                                                                                                 |
| `PAGE_VERSION_MAX`              | `100`             | Versions kept per page, 2 to 10000. Beyond it the oldest unlabelled versions are deleted; labelled versions are never pruned                                                       |
| `PAGE_VERSION_IDLE_MS`          | `600000` (10 min) | Delay in milliseconds without a change, while the page stays open, before a version is saved, 100 to 86400000. A version is also saved when the last editor leaves                 |

The connection is refused before any WebSocket exists unless the `Origin` header equals `APP_ORIGIN` and the session cookie belongs to a live, fully signed-in session. A proxy in front of the stack must pass WebSocket upgrades on `/collab` and keep idle connections open for a few minutes.

## Outgoing mail (optional, can be set in the interface instead)

Set either variable and the matching part of the interface is locked: `SMTP_URL` locks the mail server (host, port, security, account, password), `MAIL_FROM` the sender.

| Variable    | Default                   | Meaning                                                                                                                                                                              |
| ----------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `SMTP_URL`  | empty                     | `smtp://` or `smtps://` URL of the mail server, for example `smtp://smtp.example.com:587`. Empty: no mail is sent and invitation links are shown only to the person who creates them |
| `MAIL_FROM` | `Jalon <jalon@localhost>` | Sender of outgoing mail, 3 to 200 characters. Not written by the installer (the sender is set in the interface); quote a value with spaces                                           |

## GitLab sign-in (optional, can be set in the interface instead)

All three together, or none; a partial group stops the API from starting. When they are set, the interface shows them read-only. Without them, an administrator can set an issuer, a client identifier and a secret in Administration > Paramètres de l'instance (the same redirect URI applies; it is shown there). The button label and whether an unknown first sign-in creates an access request are interface-only settings.

| Variable             | Meaning                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------ |
| `OIDC_ISSUER`        | Address of the GitLab instance, for example `https://gitlab.example.com` (`https://` required in production) |
| `OIDC_CLIENT_ID`     | Identifier of the GitLab application                                                                         |
| `OIDC_CLIENT_SECRET` | Secret of the application, passed as is                                                                      |

Redirect URI to declare in GitLab: `<APP_ORIGIN>/api/auth/oidc/callback`. See [`install.md`](install.md#gitlab-sign-in).

## Fixed by the stack

These are set by `compose.yaml` and not meant to change: `API_PORT` (3000), `DATABASE_URL` (built from `POSTGRES_PASSWORD`, database `jalon` on the internal network), `VALKEY_URL` (`redis://valkey:6379`) and `ATTACHMENTS_PATH` (from `JALON_ATTACHMENTS_PATH`).

## Volumes

| Volume          | Content                                                             |
| --------------- | ------------------------------------------------------------------- |
| `postgres_data` | The database                                                        |
| `valkey_data`   | Sessions and queues                                                 |
| `attachments`   | File attachments (reserved; `jalon backup` already archives it)     |
| `caddy_data`    | Certificates and the proxy's account with the certificate authority |

Docker prefixes each name with the project name. `jalon backup` covers the database and the attachments; keep `.env` with them.
