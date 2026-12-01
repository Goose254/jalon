# Jalon

Self-hosted project management for teams that ship: issues, boards, sprints, roadmaps and documents, on your own server.

A _jalon_ is the surveyor's banded stake that marks a line across open ground, and the French word for a milestone. Jalon is the same idea for a project: plant the markers, see the line, know how far you are.

![The sign-in page](docs/images/sign-in.png)

## Status

Jalon is at an early stage. The foundations are built and tested; the project features are next.

| Area                                                                                                           | State   |
| -------------------------------------------------------------------------------------------------------------- | ------- |
| Accounts by invitation, sign-in with password and a second factor (authenticator app, passkey, recovery codes) | Working |
| Sign-in through a GitLab instance (OpenID Connect)                                                             | Working |
| User administration, sessions, access requests, audit log                                                      | Working |
| Account security page (password, factors, sessions)                                                            | Working |
| Install script and production stack                                                                            | Working |
| One-command update with backup, migrations and automatic rollback | Working |
| Signed release images and bundle (GitHub Actions, cosign) | Written, proven at the first release |
| Roles and permissions per project                                                                              | Planned |
| Projects, issues, workflows, backlog, sprints, boards, versions                                                | Planned |
| Documents with real-time co-editing                                                                            | Planned |
| Two-way GitLab integration ([guide](docs/gitlab.md)): branches, merge requests, pipelines, releases           | API built, screens to come |
| Public API ([guide](docs/api.md)): tokens for service accounts, tickets and pages, OpenAPI description | API built, screens to come |
| MCP server ([guide](docs/mcp.md)): AI assistants and agents read and write tickets and pages with a service account token | Working |
| Outgoing webhooks ([guide](docs/webhooks.md)): signed, retried, per project, to allowlisted hosts | API built, screens to come |
| Import from Jira Cloud ([guide](docs/import-jira.md)) and Confluence ([guide](docs/import-confluence.md)) | Working |

The interface is in French for now. Its strings live in translation files, so other languages can be added.

![User administration](docs/images/users.png)

## Closed by default

Jalon is designed so that nothing is reachable or visible unless it was opened on purpose, and every opening is written down.

- Every API route declares how it is protected, and the API refuses to start if one does not.
- The few routes reachable without a session are listed in the [exposure register](docs/security/exposure-register.md); a test fails when the register and the code disagree.
- Accounts exist by invitation only: no self-registration, no self-service password reset, no public links.
- Sign-in never reveals whether an account exists, and is rate limited per address and per account.
- Secrets are stored hashed or encrypted, and the audit trail is append-only at the database level.
- In production no container publishes a port except the reverse proxy; the database sits on a network with no outbound route.

See [`SECURITY.md`](SECURITY.md) to report a vulnerability.

## Install

You need a Linux server with Docker and its compose plugin, and a host name pointing to it.

Until the first signed release is published, install from a checkout of the repository:

```bash
git clone https://github.com/Goose254/jalon.git
cd jalon
./install.sh --from-source
```

The installer asks for the host name and the first administrator's address, generates every secret, starts the stack behind a bundled reverse proxy with automatic HTTPS, and prints the invitation link for the first administrator.

The full guide, including how to run behind a reverse proxy you already have and how to enable GitLab sign-in, is in [`docs/install.md`](docs/install.md). Every setting is described in [`docs/configuration.md`](docs/configuration.md).

Before opening an instance to its users, go through the [production checklist](docs/production-checklist.md). Running an instance (backups and how to verify them, restore, updates, monitoring, growth, recovering access) is covered in [`docs/operations.md`](docs/operations.md). Leaving Jira Cloud and Confluence Cloud is a step-by-step plan in [`docs/migrating-from-atlassian.md`](docs/migrating-from-atlassian.md).

## Development

You need Node 22 or later, pnpm 11, and Docker with the compose plugin.

```bash
make install   # dependencies, and a .env copied from .env.exemple
make up        # PostgreSQL, Valkey and a local mail catcher in Docker
make dev       # API on http://localhost:3100, web on http://localhost:5180
```

Then create the first administrator and open the link it prints:

```bash
pnpm --filter @jalon/api cli admin:invite you@example.com
```

`make qa E2E=1` runs every check: types, lint, formatting, unit tests, API tests against a real PostgreSQL and Valkey, build, and browser tests. `make help` lists the other targets.

### Layout

| Path              | Content                                                    |
| ----------------- | ---------------------------------------------------------- |
| `apps/api`        | NestJS API: PostgreSQL through Prisma, Valkey for sessions |
| `apps/web`        | React single-page application                              |
| `packages/shared` | Types and the permission catalogue shared by both          |
| `deploy/`         | Production stack, reverse proxy configuration, control script |
| `docs/`           | Installation, configuration, API, security                 |

## Contributing

Contributions are welcome: see [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Licence

Jalon is free software, distributed under the [GNU Affero General Public License, version 3](LICENSE). If you run a modified version as a service for others, the licence asks you to make your changes available to them.

Third-party material bundled with Jalon is listed in [`NOTICE`](NOTICE).
