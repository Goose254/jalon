# Changelog

All notable changes to Jalon are written here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

Nothing has been released yet. This section describes what the first release holds, as described in the [README](README.md) and the guides in [`docs/`](docs/).

### Added

- **Accounts and sign-in.** Accounts exist by invitation only. Password sign-in with a second factor (authenticator app, passkey or recovery codes), optional sign-in through a GitLab instance (OpenID Connect), a security page for each person (password, factors, sessions) that is the same whether the session came from a password or from the identity provider, with sensitive changes confirmed by the current password or by a fresh round trip to the provider, profile pictures (initials, built-in images or an uploaded picture, checked by the server) ([account guide](docs/account.md)), user administration, access requests, and an append-only audit log.
- **Closed by default.** Every API route declares how it is protected and the API refuses to start otherwise. The routes reachable without a session are listed in the [exposure register](docs/security/exposure-register.md), which a test compares with the code. Rate limits on sign-in, invitations, webhooks received and monitoring.
- **Roles and permissions** per instance, project and space, with custom roles and groups.
- **Projects and tickets.** Workflows, backlog, boards, sprints, versions, epics, custom fields, saved filters, search, watchers, notifications, attachments, comments, links and history. Finished tickets are archived by hand, in bulk or automatically after a delay chosen per project; they stay searchable and counted in reports. A ticket is found by its number alone in the top bar, the palette and the lists. Links between tickets are available through the public API and the MCP server.
- **Documents.** Spaces and pages with real-time co-editing, page history, comments, attachments, favourites, relations between pages and tickets, restricted pages, export, and archiving with a 30-day grace period ([restricted pages](docs/security/restricted-pages.md)).
- **GitLab integration** ([guide](docs/gitlab.md)): connections, links to projects, branches, merge requests, pipelines and releases, and automations that move tickets.
- **Public API** ([guide](docs/api.md)): tokens for service accounts, tickets and pages, idempotent creation, and an OpenAPI description.
- **Outgoing webhooks** ([guide](docs/webhooks.md)): signed, retried, per project, to allowlisted hosts. Events are written to a transactional outbox in the same database transaction as the change, so an event is no longer lost when the API stops between the change and the queueing, and each event produces exactly one delivery per webhook; `jalon doctor` counts the events that could not be handed over and the job `outbox.prune-processed` trims the table. New events `sprint.started` and `sprint.completed`. A refused certificate fails with the error code `tls`, and `NODE_EXTRA_CA_CERTS` makes the API trust a private certificate authority.
- **Import** from Jira Cloud ([guide](docs/import-jira.md)) and Confluence Cloud ([guide](docs/import-confluence.md)), with a plan for the whole move ([guide](docs/migrating-from-atlassian.md)). `jalon import jira|confluence` runs an importer against the production stack.
- **Installation and operation** ([install](docs/install.md), [operations](docs/operations.md), [configuration](docs/configuration.md), [production checklist](docs/production-checklist.md)): an install script that builds or pulls signed images and generates every secret, a Docker Compose production stack with a bundled proxy (or Traefik, or your own proxy), the `jalon` control script (start, stop, logs, backup, backup verification, restore, restore drill, update with automatic rollback, doctor), and the exposure of nothing but the proxy.
- **Monitoring endpoint.** `GET /api/monitoring/health`, closed unless `MONITORING_TOKEN` is set, reports the state of the database, Valkey, migrations, mail, storage and queues, and nothing else. `jalon monitoring-url` prints its address.
- **Scheduled maintenance.** An in-process scheduler archives finished tickets after the delay each project chose, purges archived pages after 30 days, read notifications after 90 days and idempotency records after 24 hours, records each run in the database, and is run by hand with `jalon maintenance`. `jalon doctor` warns when a job is late.
- **Encryption key rotation.** `APP_ENCRYPTION_KEY_PREVIOUS` and `jalon secrets-rotate` change `APP_ENCRYPTION_KEY` without downtime and without losing a stored secret.
- **Releases.** A tag builds multi-architecture images, signs them and the release bundle with cosign (keyless), attaches provenance and software bills of materials, and publishes `install.sh` and the bundle ([releasing](docs/releasing.md)). Every pull request builds both production images and starts the production stack.

### Known limits

The limits of the first release are listed in [Limits](docs/operations.md#limits): one instance of each service on one machine, no point-in-time recovery, no pruning of the audit log, an interface and mails in French only.
