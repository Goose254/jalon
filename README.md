# Jalon

Self-hosted project management: tickets, boards, sprints, roadmaps and documents, on your own server.

A _jalon_ is the surveyor's banded stake that marks a line across open ground, and the French word for a milestone. Jalon is the same idea for a project: plant the markers, see the line, know how far you are.

Jalon is one web application backed by an API, PostgreSQL and Valkey, installed with a script as a Docker Compose stack. The interface is in French and English, French by default; each person picks their language, and mail goes out in the recipient's ([adding a language](docs/translating.md)).

## Status

The current version is `1.0.0`, the first release. Everything listed below is built and covered by tests. What each release holds is tracked in [`CHANGELOG.md`](CHANGELOG.md), and what Jalon does not do (high availability, point-in-time recovery, object storage) is in [Limits](docs/operations.md#limits).

## What it does

**Projects and tickets**

- Projects with members, roles and private visibility; per project workflows (statuses, transitions, who may take them), issue types and custom fields.
- Tickets with rich-text descriptions, comments with mentions, attachments, links (blocks, relates, duplicates, clones), watchers, history, labels, points and dates.
- Ticket templates per project ("Modèles de ticket"): a title prefix, description, priority and labels filled in at creation, with one default template per issue type.
- Sub-tasks, epics with an optional colour (twelve to choose from) shown on their badge everywhere, cloning, moving a ticket to another project, converting to a sub-task, and bulk changes on a selection.
- A ticket list with filters, saved filters and CSV or JSON export ([guide](docs/ticket-export.md)); search across tickets and pages, where a ticket is found by its number alone (`104`, `#104`, `PROJ 104`); short links `/t/PROJ-12`; a command palette (Ctrl or Cmd + K).
- Archiving of finished tickets: one at a time, in bulk from the done column of the board ("Archiver les tickets terminés"), or automatically after a delay chosen per project (7, 14, 30 or 90 days). Archived tickets leave the board and lists but stay searchable and counted in reports.

**Planning**

- Backlog, sprints and a board with column limits. A project opens on the tab its administrators chose ("Tableau" by default), or on the one each person prefers.
- The "Planification" tab: versions (with release), epics and a roadmap ("Feuille de route").
- A calendar ("Calendrier") in each project and in "Mes tickets": tickets on their due date, sprints and versions, month and week views, due dates changed by dragging or with "Changer l'échéance", and a one-off ".ics" export of the shown period ([guide](docs/calendar.md)).
- Time tracking, opt-in per project: estimates, work logs per person and day, a "Temps" report by person, ticket, epic or week, and a CSV export; each person sees only their own entries unless allowed to see everyone's ([guide](docs/time-tracking.md)).
- Reports: sprint burndown, velocity, cumulative flow, cycle time and version progress. Each project's "Aperçu" tab shows a dashboard: tickets by status, the active sprint, due dates, the next version and the workload per assignee.
- A home page ("Accueil") with what is assigned to you, mentions, changes on watched tickets, active sprints, recent pages and project activity, laid out by each person ("Personnaliser"), with optional due-date and saved-filter blocks; "Mes tickets" for assigned, created and watched tickets.
- Notifications in the application and by mail, per event, with an optional daily digest.

**Documents**

- Standalone spaces, and a knowledge base for each project.
- Pages and folders in a tree, with icons, favourites, moving and duplicating across spaces, and archiving (purged after 30 days).
- Real-time co-editing, page versions, comments, attachments, relations between pages and tickets, Markdown export, and Markdown import ("Importer du Markdown": up to 20 `.md`, `.markdown` or `.txt` files become pages, converted on the server).
- View and edit restrictions per page; a view restriction covers the subtree and binds instance administrators too ([details](docs/security/restricted-pages.md)).

**Accounts and administration**

- Accounts by invitation only; sign-in with a password and a second factor (authenticator app, passkey, recovery codes), and optional single sign-on through a GitLab instance (OpenID Connect).
- An account area ("Mon compte"): profile with an avatar (initials, 16 built-in pictures or an own picture, cleaned of its metadata by the server), security (password, factors, passkeys, sessions, connected assistants, sensitive changes confirmed by the password or by a fresh sign-in at the provider), notifications, and preferences (language, time zone, date format, theme, start page, text size and density) ([guide](docs/account.md)).
- Administration: users, invitations and access requests, roles, groups and grants per instance, project and space, all projects and spaces, restricted pages left without a reader, integrations, service accounts, instance settings and an append-only audit log.
- A first-run screen that sets up the instance and its first administrator in the browser.
- Guest access, off by default: named outside accounts that read, and on tickets comment on, only the tickets and pages shared with them, in a separate minimal space ([model](docs/security/guest-access.md)).

**Integrations**

- GitLab ([guide](docs/gitlab.md)): branches, commits, merge requests, pipelines and releases on tickets, rules that move tickets when a merge request changes, branch and merge request creation from a ticket, version release sync. A link works with a webhook, or without one through manual resynchronisation.
- Public API `/api/v1` ([guide](docs/api.md)): service account tokens, tickets, links, comments, spaces and pages, idempotent creation, an [OpenAPI description](docs/api/openapi.json).
- MCP server `/api/mcp` ([guide](docs/mcp.md)): AI assistants read and write tickets and pages, either with a service account token or under a person's own account after a browser sign-in (off unless `MCP_PERSONAL_ENABLED=true`).
- Outgoing webhooks ([guide](docs/webhooks.md)): signed, retried, per project, to allowlisted hosts, written to a transactional outbox with the change they describe.
- Importers for Jira Cloud ([guide](docs/import-jira.md)) and Confluence Cloud ([guide](docs/import-confluence.md)), with a [migration plan](docs/migrating-from-atlassian.md).

**Interface**

Light and dark themes, a side menu that collapses and resizes on a desktop and becomes a drawer on phones and tablets, motion reduced when the system asks for it, and fonts served by the instance itself (no outside resource).

## Security

Jalon is closed by default. Every API route declares how it is protected (a permission, a signed-in session, or an explicit public or internal marker) and the API refuses to start when one does not; the few routes reachable without a session are listed with their controls in the [exposure register](docs/security/exposure-register.md), and a test fails when the register and the code disagree. A guest account is refused on every route except the few listed in the [guest surface register](docs/security/guest-surface.md), checked the same way. Permissions are checked on the server and the visibility filters live in the data access layer, so a project, space or page you cannot read answers as if it did not exist.

More: what Jalon calls out to and the address policy ([outbound calls](docs/security/outbound.md)), which instance keys amount to administration ([administration keys](docs/security/administration.md)), and how to report a vulnerability ([`SECURITY.md`](SECURITY.md)).

## Install

You need a Linux server with Docker and its compose plugin, and a host name pointing to it. Until the first signed release is published, install from a checkout:

```bash
git clone https://github.com/Goose254/jalon.git
cd jalon
./install.sh --from-source
```

The installer asks for the host name, generates every secret, starts the stack behind a bundled reverse proxy with automatic HTTPS and prints a one-time first-run address, where you finish the setup in the browser. The stack is then driven by the `jalon` control script (start, stop, logs, backup, restore, update with automatic rollback, doctor, maintenance, key rotation).

Read [`docs/install.md`](docs/install.md) for the options and for running behind a proxy you already have, then the [production checklist](docs/production-checklist.md) before opening the instance to its users.

## Development

You need Node 22 or later, pnpm 11 (pnpm only, never npm or yarn), and Docker with the compose plugin. The code runs on the host; Docker only runs PostgreSQL, Valkey and a mail catcher (Mailpit).

```bash
make install   # dependencies, and a .env copied from .env.exemple
make up        # PostgreSQL, Valkey and Mailpit in Docker; creates the jalon_test database
make dev       # API on http://localhost:3100, web on http://localhost:5180
```

On a fresh database the API prints a first-run address (`Première configuration : http://localhost:5180/installation#...`) in its log: open it to set up the instance and its first administrator. `pnpm --filter @jalon/api cli admin:invite you@example.com` creates an administrator invitation instead. Mail sent in development lands in Mailpit, at http://localhost:8028.

| Command                     | What it does                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------ |
| `make tsc`                  | Typecheck every package (shared packages built first)                                            |
| `make eslint`               | ESLint on the whole workspace                                                                    |
| `make prettier`             | Formatting check (`make format` fixes it)                                                        |
| `make vitest`               | Unit tests                                                                                       |
| `make test`                 | API tests against a real PostgreSQL (`jalon_test`) and Valkey                                    |
| `make e2e`                  | Browser tests with Playwright (Chromium: `pnpm --filter @jalon/web exec playwright install chromium`) |
| `make build`                | Build the shared packages, the API and the web application                                       |
| `make neutral`              | Refuse the forbidden terms listed in `NEUTRAL_FORBIDDEN` or a local `.neutral-forbidden`         |
| `make qa`                   | Every gate in sequence, with a summary table (`E2E=1` adds the browser tests, `FAST=1` stops at the first failure) |
| `make prod-up`, `prod-down` | Install and run the production stack locally from source, on http://localhost:8090               |

`make help` lists every target. Ports are set in `.env`: API 3100, web 5180, PostgreSQL 5440, Valkey 6390, Mailpit 8028. Contribution rules are in [`CONTRIBUTING.md`](CONTRIBUTING.md) and the code base rules in [`AGENTS.md`](AGENTS.md) (in French).

### Layout

| Path                       | Content                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `apps/api`                 | NestJS API: PostgreSQL through Prisma, Valkey, configuration validated when it starts      |
| `apps/web`                 | React single-page application (Mantine, TanStack Query, i18next)                           |
| `packages/shared`          | The permission catalogue and the types shared by the API and the web application           |
| `packages/editor`          | The document schema of the editor, and its Markdown conversion                             |
| `docker/`, `compose*.yaml` | Development services, and the Dockerfiles of the production images                         |
| `deploy/`, `install.sh`    | Production stack, reverse proxy configuration, the `jalon` control script and the installer |
| `docs/`                    | The guides listed below                                                                    |

## Documentation

| File                                                                         | What it covers                                                                                 |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| [`docs/install.md`](docs/install.md)                                         | Installing, the first-run screen, serving behind another proxy, the `jalon` commands, updates  |
| [`docs/configuration.md`](docs/configuration.md)                             | Every setting of `.env`, its default and meaning, and what the interface can set instead       |
| [`docs/operations.md`](docs/operations.md)                                   | Running an instance: backups, restore, monitoring, the doctor, maintenance jobs, key rotation  |
| [`docs/production-checklist.md`](docs/production-checklist.md)               | What to check before opening an instance, and what a proxy in front must forward               |
| [`docs/account.md`](docs/account.md)                                         | The account area: profile and avatar, security, notifications, preferences                     |
| [`docs/api.md`](docs/api.md)                                                 | The public API `/api/v1`: service accounts, tokens, routes, errors, limits                      |
| [`docs/mcp.md`](docs/mcp.md)                                                 | The MCP server for AI assistants: personal connections, service account tokens, tools          |
| [`docs/webhooks.md`](docs/webhooks.md)                                       | Outgoing webhooks: events, payloads, signatures, retries, guarantees                           |
| [`docs/gitlab.md`](docs/gitlab.md)                                           | The GitLab link: bot token, connections, project links with or without webhook, rules          |
| [`docs/automation.md`](docs/automation.md)                                   | Automation rules per project: triggers, conditions, actions, limits, the run log               |
| [`docs/recurring-tickets.md`](docs/recurring-tickets.md)                     | Recurring tickets per project: schedules, title variables, missed dates, the log               |
| [`docs/inbound-mail.md`](docs/inbound-mail.md) | Incoming email: project addresses, replies to notifications, who may write in, the mailbox setup |
| [`docs/calendar.md`](docs/calendar.md)                                       | The calendar of a project and of "Mes tickets": views, rescheduling, time zones, `.ics` export |
| [`docs/ticket-export.md`](docs/ticket-export.md)                             | Exporting a ticket list as CSV or JSON                                                         |
| [`docs/translating.md`](docs/translating.md)                                 | Languages: what is translated, what is not, and how to add a language                          |
| [`docs/time-tracking.md`](docs/time-tracking.md)                             | Time tracking per project: permissions and privacy, durations, the report, the CSV export      |
| [`docs/import-jira.md`](docs/import-jira.md)                                 | The Jira Cloud importer                                                                        |
| [`docs/import-confluence.md`](docs/import-confluence.md)                     | The Confluence Cloud importer                                                                  |
| [`docs/migrating-from-atlassian.md`](docs/migrating-from-atlassian.md)       | A step-by-step plan for leaving Jira and Confluence                                            |
| [`docs/releasing.md`](docs/releasing.md)                                     | How a maintainer cuts and checks a signed release                                              |
| [`docs/security/exposure-register.md`](docs/security/exposure-register.md)   | Every route reachable without a session, and its control (in French, read by a test)           |
| [`docs/security/outbound.md`](docs/security/outbound.md)                     | Everything Jalon calls out to, and the address policy                                          |
| [`docs/security/administration.md`](docs/security/administration.md)         | Which instance keys amount to administration, and which can be delegated                       |
| [`docs/security/restricted-pages.md`](docs/security/restricted-pages.md)     | Restricted pages, pages left without a reader, archived spaces                                 |
| [`docs/security/guest-access.md`](docs/security/guest-access.md)             | Guest access: what a guest can and cannot see, the guard rule, switching it off                |
| [`docs/security/guest-surface.md`](docs/security/guest-surface.md)           | Every route a guest may call (in French, read by a test)                                       |

## Licence

Jalon is free software, distributed under the [GNU Affero General Public License, version 3](LICENSE). If you run a modified version as a service for others, the licence asks you to make your changes available to them.

Third-party material bundled with Jalon is listed in [`NOTICE`](NOTICE).
