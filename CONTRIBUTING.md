# Contributing to Jalon

Thank you for considering a contribution. Jalon is young and has no release yet, but its features (tickets, planning, documents, administration, integrations) are built and tested; the [README](README.md) gives the overview. Issues, ideas and pull requests are welcome.

## Before you start

- For anything larger than a small fix, open an issue first so the approach can be agreed before you spend time on it.
- For a security problem, do not open an issue: follow [`SECURITY.md`](SECURITY.md).

## Development setup

You need Node 22 or later, pnpm 11, and Docker with the compose plugin.

```bash
make install   # dependencies, and a .env copied from .env.exemple
make up        # PostgreSQL, Valkey and a local mail catcher in Docker
make dev       # API on http://localhost:3100, web on http://localhost:5180
```

On a fresh database the API prints a first-run address in its log (`Première configuration : http://localhost:5180/installation#...`): open it to set up the instance and your administrator account. Or create an administrator invitation and open the link it prints:

```bash
pnpm --filter @jalon/api cli admin:invite you@example.com
```

`make help` lists every target.

## Before you open a pull request

Run the whole gate:

```bash
make qa E2E=1
```

It installs, typechecks, lints, checks formatting, runs the unit tests, the API tests against a real PostgreSQL and Valkey, builds, and runs the browser tests. A pull request is expected to pass it.

## Rules of the code base

The project rules are in [`AGENTS.md`](AGENTS.md) (in French, like the code comments and the interface). The ones that matter most:

- **Closed by default.** Every API route carries exactly one protection marker. A new route reachable without a session must be added to [`docs/security/exposure-register.md`](docs/security/exposure-register.md) with the reason it is open and the control on it.
- **Database access through repositories only**, and never a secret in a log, an audit row or a response.
- **Interface text lives in the translation files**, never in a component.
- **Identifiers in English; comments and interface text in French.** User documentation (this file, the README, `docs/install.md`, `docs/configuration.md`) is in English.
- **No organisation, host or person named in the repository.** Examples use `example.com`.

## Database migrations

Migrations are forward-only and additive within a release line: add tables and columns, never drop or rename them in the same line, so the previous release still understands the new schema. Removing or renaming something waits for a later release that no longer needs it. Write each migration to run once, and never edit one that has been released. The API refuses to start on a database whose applied migrations differ from the ones its image carries, and `jalon update` restores the pre-update backup when a migration fails.

## Commits

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/), in English: `feat(identity): add passkey naming`, `fix(install): refuse a port already in use`.

## Licence

Jalon is distributed under the GNU Affero General Public License, version 3. By contributing, you agree that your contribution is distributed under the same licence.
