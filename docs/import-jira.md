# Importing from Jira

`cli import:jira` reads a Jira Cloud site through its REST API and creates the matching projects, tickets, comments, attachments, links, history and custom fields in Jalon. It is meant for an administrator who is leaving Jira. It only reads from Jira, never writes to it, never creates user accounts and never sends mail.

For the whole path from Jira and Confluence to Jalon (preparation, rehearsal, cutover checklist, rollback), see [Migrating from Atlassian](migrating-from-atlassian.md).

By default the command is a **dry run**: it reads everything, prints a report and writes nothing. Nothing is written to Jalon until you add `--apply`.

## Before you start

- A Jira Cloud site and an account that can browse the projects you want to import.
- An [API token](https://id.atlassian.com/manage-profile/security/api-tokens) for that account. The token is read from the environment variable `JIRA_API_TOKEN` or from a file given with `--token-file`. It is never accepted as an option value and never printed.
- The people who appear in Jira (reporters, assignees, commenters, watchers) should already have an account in Jalon if you want their work attributed to them. Invite them first; any account status works, including invited and deactivated ones.
- A database backup. Importing into a database you care about is a write you should be able to undo.

## Usage

```bash
export JIRA_API_TOKEN='...'
pnpm --filter @jalon/api cli import:jira \
  --site https://your-site.atlassian.net \
  --email you@example.com \
  --projects ABC,DEF \
  --mapping ./mapping.json
```

On the production stack the command runs in the `api` container, from the installation directory:

```bash
docker compose exec -e JIRA_API_TOKEN api node dist/cli.js import:jira --site https://your-site.atlassian.net --email you@example.com
```

Files named by `--mapping`, `--token-file` and `--mapping-template` are read and written inside the container: copy them there first (`docker compose cp`) and read the report back from the command output.

| Option                    | Meaning                                                                                            |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| `--site URL`              | The Jira Cloud site, for example `https://your-site.atlassian.net`. HTTPS is required.             |
| `--email ADDRESS`         | The account the token belongs to.                                                                  |
| `--token-file FILE`       | Read the token from this file instead of `JIRA_API_TOKEN`.                                         |
| `--projects KEY,KEY`      | The Jira projects to read. Default: every project the account can see.                             |
| `--mapping FILE`          | The people mapping file (see below).                                                               |
| `--mapping-template FILE` | Write a mapping file that lists every Jira account seen, each set to `null`.                       |
| `--rate N`                | Requests per second sent to Jira (default 5, at most 50).                                          |
| `--apply`                 | Write to Jalon. Without it the command is a dry run.                                               |
| `--yes-production`        | Allow `--apply` when `NODE_ENV=production`. The command refuses to write in production without it. |

Exit codes: 0 when every project was read (and written with `--apply`), 1 when a project is blocked or failed or the run was refused, 2 for a usage error.

## The mapping file

A JSON object. Each key is a Jira account id; each value is the email address of an existing Jalon user, or `null` to leave that person unmapped:

```json
{
  "5b10a2844c20165700ede21g": "alice@example.com",
  "712020:0a1b2c3d-0000-0000-0000-000000000000": "bob@example.com",
  "5b10ac8d82e05b22cc7d4ef5": null
}
```

- Addresses are matched case-insensitively. An address with no Jalon user stops the run before anything is written.
- A person who is mapped becomes the reporter, assignee, comment author, watcher or history actor, and a Jira mention of them becomes a Jalon mention.
- An unmapped person (`null`, or absent from the file) leaves the field empty. For a reporter or a comment author the text keeps the attribution as a first paragraph: "Importé de Jira, auteur : Display Name". Mentions of an unmapped person become plain text. Jira app accounts (add-ons, automation) are shown with `(app)` in the people list; they are normally left unmapped.
- The file may also be the sectioned form used by the [Confluence importer](import-confluence.md): `{ "people": { ... }, "spaces": { ... } }`. This command reads the `people` section and ignores `spaces`, so one file serves both imports.
- To build the file, run a dry run with `--mapping-template FILE`. The dry run report lists the people seen in Jira sorted by display name, and the template lists their account ids in the same order; fill in the addresses.

## The dry run report

For each project the report shows the number of tickets, comments, attachments (with their total size), links, epics and history entries; how each Jira issue type, status and priority maps; the custom fields found with the kind each becomes or why it is skipped; the Jira accounts seen with their mapping state; the rich-text node kinds that have no equivalent; and anything that blocks the project.

The report contains counts, ticket keys, type, status and field names, and for people only the display name and the mapping state. Ticket titles and content are never printed.

A project is **blocked** when:

- its key is already used by a Jalon project that was not imported from this Jira site;
- one of its ticket numbers is already used in Jalon by a ticket that was not imported from this site;
- its key is not a valid Jalon key (2 to 10 capitals and digits, starting with a letter).

With `--apply`, a blocked project is skipped and the others are imported.

## What is imported

| Jira                     | Jalon                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project                  | A project with the same key, name and description. The Jira project lead becomes the lead when mapped. No member is added.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Ticket                   | A ticket with the same number: `ABC-12` stays `ABC-12`. The project counter is set past the highest number.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Issue types and statuses | Matched to the project's existing ones in this order: exact name (case, accents and surrounding spaces ignored), the name without a trailing inclusive suffix such as `(e)`, `(s)`, `(es)` (so `Terminé(e)` matches `Terminé`), the built-in aliases, and only then created. The report says which rule matched. A new status takes its Jira status category and gets an open "from any status" transition. The aliases are `Task`, `To Do`, `In Progress`, `Done`, `Fini` and `Fait`, matching the default `Tâche`, `À faire`, `En cours` and `Terminé`.                                                                                                                                                                                                                    |
| Priority                 | By name: Highest, High, Medium, Low, Lowest. Any other name becomes medium and is reported.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Description and comments | Converted from Atlassian Document Format to the Jalon rich text (see below).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Dates                    | Creation and update dates of tickets, comments and history entries are those of Jira.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Labels, due date         | Kept. Labels beyond 20 per ticket are dropped and reported.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Epics and parents        | The parent link is kept when the parent is an epic and the ticket has no children of its own. Other parent links are dropped and reported (Jalon has one level of epic parent). The classic "Epic Link" field is read as a parent.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Links                    | `Blocks`, `Relates` and `Duplicate` map to `blocks`, `relates` and `duplicates`. Other link types become `relates` and are reported. A link to a ticket of a project that is neither in this run nor imported earlier is left out.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Attachments              | Downloaded with the token and stored by the attachment storage, with its size limit and type detection from the file content. A file over the limit is skipped and reported.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| History                  | The Jira changelog becomes history entries. Status, assignee, priority, title, type, labels, parent and due date keep their Jalon field. A description change becomes a native description entry (the changelog only has plain text, so before and after are documents of that text). Parent changes (`Parent`, `Epic Link`, `IssueParentAssociation`) become parent entries; a parent outside the import is kept as its key in text. Attachment and link changes become native attachment and link entries when the changelog names the file or the other ticket. The rank field (whatever its translated name), Jira internal fields, `resolution` and `Comment` are dropped and counted in the report. Every other field is kept as a row named `jira:<Jira field name>`. |
| Watchers                 | Mapped Jira watchers, the reporter, the assignee, comment authors and the people mentioned in comments watch the ticket.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Custom fields            | Single-line text, multi-line text, number, date, single choice and multiple choice fields are created on the project (one field per Jira field name) with their values. Choices are created from the values found.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Other custom fields      | Their value is appended to the description under a "Champs Jira" heading, unless the field is a Jira internal one (see below). Jira's ranking field gives the order of the backlog: within each project, new tickets are ranked in the Jira rank order, tickets without a rank last by number.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Search                   | Imported titles, descriptions and comments are searchable like any other.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

### Internal Jira fields and noisy history

Some custom fields are Jira's own machinery, not data people typed: the development summary, the ticket colour, vulnerability and design links, agent or automation sessions. The report lists them as `skipped, Jira internal`; they are not created, not appended to the description and their history is dropped. A field whose line says `kind "..." has no equivalent` is a real field with a kind Jalon lacks: its values are kept under "Champs Jira". An empty Atlassian team field never appears at all. The history of Jira's rank field is dropped too (reordering is not worth keeping). The report counts what was dropped, and lists the history entries kept as `jira:<field>` rows with a count per Jira field name, so you can see what they are.

### Rich text

Descriptions and comments are converted node by node. Kept: paragraphs, headings (levels above 3 become 3), bullet, numbered and task lists, quotes, code blocks, rules, line breaks, links, bold, italic, strikethrough and inline code, mentions, links to imported tickets, emoji (as text), dates and statuses (as text). Panels and expands become quotes, tables become one line per row with cells separated by `|`, media become a line naming the attached file. Underline, text colour, subscript and the like are dropped and the text is kept. Any other node is replaced by its text and counted in the report. A document too large for Jalon is cut at a block boundary with a final note.

## What is not imported

- Boards, sprints, versions, components, workflows with their conditions, permissions and roles, automation rules, dashboards, saved filters and notifications.
- Work logs, voting, issue security levels, and restricted comment visibility: a comment restricted to a role or a group in Jira is imported visible to every member of the project (the report counts them).
- Jira users and groups: no account is created. Project members are not created either; add them in Jalon after the import.
- Archived projects, and tickets you cannot browse with the token.
- Confluence: see [Importing from Confluence](import-confluence.md).

## Applying

```bash
pnpm --filter @jalon/api cli import:jira --site https://your-site.atlassian.net --email you@example.com --mapping ./mapping.json --apply
```

Each project is written in a single database transaction: a failure leaves no half-imported project, and the attachment files already stored for it are removed. The other projects of the run are not affected. The command prints progress as counts only.

## Re-running

An external-reference table records everything that was imported. Running the command again skips what is already there and imports what is new: tickets, comments, attachments and links added in Jira since. Already imported tickets are not updated from Jira: their fields, history and watchers are not applied again. A link that pointed to a project not imported yet is created once that project is imported.

If you add a ticket by hand in Jalon in an imported project with a number that Jira later uses, the project is blocked until you resolve the clash.

## Checking the result

1. Compare the dry run report with the `--apply` output: the counts should match.
2. Open the imported projects and compare ticket counts per status with Jira.
3. Open a few tickets with rich descriptions, attachments, links and history, and search a word from an imported comment.
4. Imported projects have no members: the importer grants nothing. An instance administrator opens "Administration, Projets de l'instance", grants themself access to the project, then adds the members. Reporters and comment authors who were not mapped leave the field empty, with an attribution line ("Importé de Jira, auteur : ...") in the text.
5. Create a new ticket and check that its number follows the highest imported one.

## Security notes

- The token is never part of a URL, an error message or the output. It is sent only to the site given by `--site`; any other address is refused, and attachment downloads follow redirects only over HTTPS and without the token.
- Keep the mapping file, the token file and the saved reports outside the repository.
