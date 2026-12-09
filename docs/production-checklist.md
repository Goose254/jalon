# Production checklist

Go through this list before you open an instance to its users. Each line points to the section that explains it. It assumes an installation made with `install.sh` in `/opt/jalon` (see [`install.md`](install.md)).

## Before opening

- [ ] **DNS.** The host name resolves to the machine (or to the proxy in front of it). See [Three ways to serve the site](install.md#three-ways-to-serve-the-site).
- [ ] **TLS.** Either the bundled proxy gets certificates itself (ports 80 and 443 must reach the machine from the internet), or another proxy terminates TLS in front of the stack and forwards what [the table below](#what-a-proxy-in-front-must-forward) lists. A plain-HTTP install is a trial: do not put real data in it. See [Behind a reverse proxy you already run](install.md#behind-a-reverse-proxy-you-already-run).
- [ ] **Environment file.** `.env` is mode 600 and holds the database password, `APP_ENCRYPTION_KEY` and `MONITORING_TOKEN`. Every setting is in [`configuration.md`](configuration.md); `jalon doctor` checks the mode.
- [ ] **Encryption key saved apart.** A copy of `.env` (at least `APP_ENCRYPTION_KEY`) is in a password manager or an encrypted vault, not in the backups and not on this machine only. See [What to back up](operations.md#what-to-back-up) and [what is lost without the key](operations.md#what-is-lost-if-app_encryption_key-is-lost).
- [ ] **Mail tested.** `SMTP_URL` and `MAIL_FROM` are set and a real message was sent and received. See [Email](operations.md#email).
- [ ] **First run completed.** The first-run setup of the instance is finished and the first administrator has signed in with a second factor. See [First sign-in](install.md#first-sign-in).
- [ ] **Backups scheduled.** `jalon backup` runs from cron, backups are copied off the machine, and old ones are removed. See [Schedule it](operations.md#schedule-it), [Retention](operations.md#retention) and [Copy it off the machine](operations.md#copy-it-off-the-machine).
- [ ] **One restore drill done.** `jalon restore <backup> --to-scratch` passed on a recent backup, and you noted how long it took. See [the drill](operations.md#prove-a-backup-restores-the-drill).
- [ ] **Monitoring pointed at the endpoint.** An uptime checker calls `GET /api/monitoring/health` with the bearer token (`jalon monitoring-url` prints the address), and something watches the certificate expiry, the free disk and the age of the last backup. See [The monitoring endpoint](operations.md#the-monitoring-endpoint).
- [ ] **Doctor is clean.** `jalon doctor` reports no failure and you understand each warning. See [The doctor](operations.md#the-doctor).
- [ ] **Updates policy.** Someone owns updates, knows to run `jalon doctor` and `jalon backup verify` before, and `jalon update` (which rolls back by itself on failure). See [Updates and rollback](operations.md#updates-and-rollback).
- [ ] **Sign-in policy.** Decide how people get in: invitations only (the default), and single sign-on through GitLab if you use it. Know how to recover an administrator. See [GitLab sign-in](install.md#gitlab-sign-in) and [Recovering access](operations.md#recovering-access).
- [ ] **Exposure register read.** You know every route reachable without a session and why. See the [exposure register](security/exposure-register.md).
- [ ] **Firewall.** Only the proxy's ports are published (80 and 443, or the one port your own proxy uses). `docker ps` shows no other published port. A host firewall that does not know Docker (ufw, for one) does not filter published container ports: check from another machine. See [What runs where](operations.md#what-runs-where).
- [ ] **Time.** An NTP client runs on the host. See [Time and time zone](operations.md#time-and-time-zone).

## What a proxy in front must forward

Everything below is what the bundled proxy (`deploy/Caddyfile`) does and what the API relies on.

| Path                                                                                                                                | Goes to          | Notes                                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/*`                                                                                                                            | `api`, port 3000 | Large request bodies: attachments are up to 25 MB (`ATTACHMENT_MAX_BYTES`), so allow about 26 MB                                               |
| `/hooks/*`                                                                                                                          | `api`, port 3000 | GitLab webhooks. Reachable from your GitLab without a session                                                                                  |
| `/collab`                                                                                                                           | `api`, port 3000 | The co-editing WebSocket: pass `Upgrade` and `Connection`, keep the path, do not buffer, keep idle connections open for minutes                |
| `/.well-known/oauth-protected-resource/api/mcp`, `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server` | `api`, port 3000 | These three exact paths only, and only needed when people connect their own AI assistant (`MCP_PERSONAL_ENABLED=true`, see [`mcp.md`](mcp.md)) |
| everything else                                                                                                                     | `web`, port 8080 | The static application. `/healthz` is not routed to the API and must stay unreachable from outside                                             |

The Traefik labels of `deploy/compose.behind-proxy.yaml` and the nginx block below both route these three paths; a proxy of your own needs the same three exact rules, or assistants cannot find how to sign in. Service account tokens on `/api/mcp` work without them.

For every request: keep the `Host` header, and the `Origin` and `Cookie` headers unchanged (state-changing requests are refused when `Origin` is not exactly `APP_ORIGIN`), and set `X-Forwarded-For` to the client address. `TRUSTED_PROXY_HOPS` is the number of proxies between the browser and the API: with one proxy that sets the header itself (the example below), the API reads the last entry. A wrong value makes every user appear to come from one address and trips the sign-in limits (see [Troubleshooting](operations.md#troubleshooting)).

## Worked example: your own Traefik or nginx

The stack of `deploy/compose.behind-proxy.yaml` is the production stack without the bundled proxy. It publishes no port. Its `web` listens on 8080 and its `api` on 3000, both on the external Docker network `traefik-public`, which you create (`docker network create traefik-public`) or which your Traefik already provides. It reads the same `.env` as the main stack, plus `JALON_HOST` (the bare host name, no port) and the two image names (`JALON_API_IMAGE`, `JALON_WEB_IMAGE`); it fixes the origin to `https://$JALON_HOST` and `TRUSTED_PROXY_HOPS` to 1. Start it with:

```bash
docker compose -f compose.behind-proxy.yaml up -d --wait
```

The control script `jalon` reads `compose.yaml` of the installation directory, so with this file use `docker compose -f compose.behind-proxy.yaml ...` for the same jobs, for example `docker compose -f compose.behind-proxy.yaml exec -T api node dist/cli.js maintenance:run`. The backup, restore and update commands of `jalon` were not tried against this file.

### Traefik

The file already carries the labels. Nothing is to be written. What your Traefik must provide, because the labels name it:

- the external network `traefik-public`;
- an entry point named `websecure`;
- a certificate resolver named `letsencrypt`.

What the labels do, as written in the file: the `web` service has the router `jalon-web` (rule `Host(<JALON_HOST>)`, priority 1, port 8080), and the `api` service has the router `jalon-api` (rule `Host(<JALON_HOST>) && (PathPrefix(`/api`) || PathPrefix(`/hooks`) || PathPrefix(`/collab`))`, priority 100, port 3000). The explicit priorities make the API router win over the web router whatever the rule lengths. `/collab` needs no label of its own: it is part of the API rule.

Check in your static configuration, not in the labels: the timeouts of the `websecure` entry point (`respondingTimeouts`: read, write and idle) and any body-size or buffering middleware you attach globally, because they apply to a 25 MB upload and to a quiet editor. This example was **written from the compose file alone and was not run**: there was no Traefik to run it against. That Traefik passes WebSocket upgrades and sets `X-Forwarded-For` by itself is Traefik's documented behaviour, not something checked here.

### nginx

nginx must reach the containers, which publish nothing: run it as a container on the same network, and reach them by service name. This server block was written from the compose file and **was run** (see below), except its three `location =` lines for the discovery documents, which were added afterwards and were not part of that run:

```nginx
upstream jalon_web {
    server web:8080;
}

upstream jalon_api {
    server api:3000;
}

map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 80;
    server_name jalon.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name jalon.example.com;

    ssl_certificate     /etc/nginx/tls/fullchain.pem;
    ssl_certificate_key /etc/nginx/tls/privkey.pem;

    # 25 MiB attachments plus the multipart envelope; nginx's default is 1 MB.
    client_max_body_size 26m;

    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    # One proxy in front (TRUSTED_PROXY_HOPS=1): the API reads the last entry, so set it to the address nginx saw.
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;

    location /collab {
        proxy_pass http://jalon_api;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_buffering off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    location ~ ^/(api|hooks)(/|$) {
        proxy_pass http://jalon_api;
        proxy_request_buffering off;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }

    # The three OAuth discovery documents that AI assistants read before a person signs in (MCP_PERSONAL_ENABLED=true).
    # Exact paths only: nothing else under /.well-known reaches the API.
    location = /.well-known/oauth-protected-resource/api/mcp { proxy_pass http://jalon_api; }
    location = /.well-known/oauth-protected-resource         { proxy_pass http://jalon_api; }
    location = /.well-known/oauth-authorization-server       { proxy_pass http://jalon_api; }

    location / {
        proxy_pass http://jalon_web;
    }
}
```

Run it on the network, with your certificate files (the `nginx` image listens on 80 and 443; this exact command was not run, see below for what was):

```bash
docker run -d --name jalon-nginx --restart unless-stopped --network traefik-public \
  -p 80:80 -p 443:443 \
  -v /etc/jalon-nginx/jalon.conf:/etc/nginx/conf.d/default.conf:ro \
  -v /etc/jalon-nginx/fullchain.pem:/etc/nginx/tls/fullchain.pem:ro \
  -v /etc/jalon-nginx/privkey.pem:/etc/nginx/tls/privkey.pem:ro \
  nginx:stable-alpine
```

Start the Jalon stack before nginx: nginx resolves `web` and `api` when it starts and refuses to start if it cannot. If you restart the stack and its containers change address, reload nginx.

What was run, against a throwaway production-mode stack of `deploy/compose.behind-proxy.yaml` (project `jalon-drill-px`) with the server block above, a self-signed certificate, another host name and port, and `nginxinc/nginx-unprivileged:1.31.7-alpine` listening on 8080 and 8443:

| Request through nginx                                           | Result                                                                              |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `GET /`                                                         | 200, the web application                                                            |
| `GET /api/auth/methods`                                         | 200, from the API                                                                   |
| `GET /healthz`, `GET /api/healthz`                              | 404 both                                                                            |
| `GET /api/monitoring/health` with the token                     | 200 with the six checks                                                             |
| `POST /hooks/gitlab/<unknown id>`                               | 404 from the API                                                                    |
| `POST /api/auth/login` with a 20 MB body                        | 403 from the API: the body went through                                             |
| the same with a 30 MB body                                      | 413 from nginx                                                                      |
| `GET /collab` with the WebSocket upgrade headers, over HTTP/1.1 | 401, the same answer as asking the API directly, so the upgrade reaches its handler |
| the same request without the upgrade headers                    | 404                                                                                 |

Not run: a complete WebSocket session (it needs a signed-in browser), the redirect from port 80, the client address the API sees behind nginx, an upload of a real attachment, the 3600-second idle time of a real editor, and a certificate from a real authority. The timeout values in the block are chosen, not measured. Over HTTP/2 the upgrade headers did not reach the API (404): the block relies on the co-editing connection being opened over HTTP/1.1, which a browser does for WebSockets by default but which was not checked with a browser.
