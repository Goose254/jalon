# Migrating from Jira Cloud and Confluence Cloud

This is a plan you can follow from the first day of preparation to closing the Atlassian site. It ties together the two importers ([Jira](import-jira.md) and [Confluence](import-confluence.md)), the operations commands of [`operations.md`](operations.md) and the decisions only you can take.

The importers read from Atlassian and write to Jalon. They never write to Atlassian, never create accounts, never grant anybody access and never send mail. Everything outside their reach (making Atlassian read-only, creating accounts, giving access, telling people) is on the checklists below.

Everything below uses `jalon.example.com` for your Jalon, `example.atlassian.net` for the Atlassian site and `example.com` for addresses.

What was verified when this guide was written: the importer command lines, their usage text, the way to get files into the container and the `--yes-production` rule were run against a stack built from source. The importers were **not** run against a real Atlassian site, because none was available. Everything this guide says about what they import comes from reading the importer guides and the code. Steps on the Atlassian side were not run and use Atlassian's own screens, which change: check their documentation.

## What you get, and what you do not

Read this first. It decides whether the migration is acceptable.

**Jira, imported:** projects (key, name, description, lead when mapped), tickets with their numbers (`ABC-12` stays `ABC-12`), types, statuses and priorities matched by name, descriptions and comments, creation and update dates, labels, due dates, epic parents (one level), links (`Blocks`, `Relates`, `Duplicate`; others become `relates`), attachments, the changelog as history, watchers, custom fields of the simple kinds, and the backlog order.

**Jira, not imported:** boards, **sprints** and **versions** (so a ticket's current sprint and fix version are not set; where the changelog mentions them they may appear as history rows named `jira:<field>`), components, workflows with their conditions, permissions and roles, automation rules, dashboards, saved filters, work logs, voting, issue security levels, **project members**, users and groups, archived projects, and tickets the token's account cannot browse. A comment restricted to a role or a group in Jira is imported visible to every member of the project.

**Confluence, imported:** the page trees of the spaces you name, page bodies converted to Jalon documents, the current version, optionally the last N earlier versions, labels (as a last paragraph), attachments and raster images.

**Confluence, not imported:** personal spaces (never), archived spaces (unless asked), blog posts, comments and inline comments, page properties, likes, watchers, whiteboards, databases, templates, space permissions and settings, earlier versions of attachments, attachments over the size limit, trashed pages, and **restricted pages and their whole subtrees** (unless you ask, and then the restriction is not applied). Macros without an equivalent are replaced by the text of their body. Pages Jalon cannot represent in full are imported as plain text or cut, and counted as flagged.

**People:** nobody is created. A person you map by address must already have a Jalon account; one you leave unmapped gets empty authorship, with an attribution line ("Importé de Jira, auteur : ...") in the text of tickets and comments.

**Access:** nobody is given access. After the import every imported project and standalone space has no member until an administrator grants access.

**Links:** a link from a page to an imported ticket (a Jira issue macro, or a `/browse/KEY-1` link on your site) becomes a ticket reference when the ticket exists in Jalon, so **import Jira before Confluence**. A link between two imported pages becomes a page reference. A link to anything not imported becomes plain text. Links in Jira tickets to Confluence pages stay ordinary links to the Atlassian site and stop working when you close it.

**Re-running** (see [Why the cutover is a single import for Jira](#why-the-cutover-is-a-single-import-for-jira)): the Jira importer adds what is new and never updates a ticket already imported; the Confluence importer adds new pages and updates a page only when Confluence has a newer version and nobody edited it in Jalon.

## 1. Prerequisites

1. **A running, backed-up production Jalon**, set up with [`operations.md`](operations.md): scheduled backups, a verified copy off the machine, a restore drill that passed, monitoring, and outgoing mail configured if you want invitations to be sent (without `SMTP_URL`, you pass each link on by hand).
2. **An Atlassian API token.** Create it at `https://id.atlassian.com/manage-profile/security/api-tokens` for an account that can **browse every project and view every space** you will import. Tickets and pages that account cannot see are silently not imported, so use an administrator of Jira and of Confluence, not an ordinary user. One token serves both products. The importers take it from the environment variable `JIRA_API_TOKEN` (or `CONFLUENCE_API_TOKEN` for Confluence) or from `--token-file`, never from an argument. Do not save it in a file in the repository or in your shell history; `read -rs JIRA_API_TOKEN; export JIRA_API_TOKEN` keeps it out of both.
3. **The list of projects and spaces.** For Jira, the keys to import. Each must be a valid Jalon key (2 to 10 capitals and digits, starting with a letter) and not already used in Jalon. For Confluence, the keys of the spaces, and for each, where it goes: into the knowledge base of a Jalon project (that project must already exist, which is why Jira goes first), or into a standalone space with a key and a name.
4. **The list of people to map.** Everybody who appears as reporter, assignee, commenter, watcher, author or mention. People who left the company can stay unmapped. Decide for each person who stays whether they get an account, and their address (matching is case-insensitive).
5. **Accounts for those people, created before the import.** The importers do not create accounts. Invite each person in the administration ("Utilisateurs"), or with `POST /api/admin/invitations` and `{ "email": "alice@example.com" }`. Any account status counts for the mapping, an invited and not yet activated account included, so you can invite everyone now and let them activate later. There is no bulk import of accounts today.
6. **A project access plan.** Jira members and roles are not imported. Write down, from Jira's "People" page of each project, who is a member and with what weight, and decide which Jalon role each gets: `project-admin`, `project-lead`, `project-member` or `project-viewer` for projects; `space-admin`, `space-member` or `space-viewer` for standalone spaces. Groups can hold grants too.
7. **The attachment limit.** `ATTACHMENT_MAX_BYTES` is 25 MB by default. The importers skip, and report, every file over it. Look at the largest files in Jira (the dry run reports the total size and the count over the limit); raise the setting in `.env` and run `jalon restart` before the import if you need to, remembering that backups grow with it.
8. **Time.** Ask the owner of each Atlassian product for a read-only window. How long it needs is what the rehearsal measures.

## 2. Prepare the mapping file once, for both importers

One JSON file with two sections serves both commands: `import:jira` reads `people` and ignores `spaces`.

```json
{
  "people": {
    "5b10a2844c20165700ede21g": "alice@example.com",
    "712020:0a1b2c3d-0000-0000-0000-000000000000": "bob@example.com",
    "5b10ac8d82e05b22cc7d4ef5": null
  },
  "spaces": {
    "TEAM": { "project": "ABC" },
    "DOCS": { "key": "WIKI", "name": "Documentation" },
    "OLD": null
  }
}
```

To start from the real lists, let the importers write templates from a dry run. The files are written inside the `api` container, so read them back with `cat`:

```bash
cd /opt/jalon
read -rs JIRA_API_TOKEN; export JIRA_API_TOKEN
docker compose exec -T -e JIRA_API_TOKEN api node dist/cli.js import:jira \
  --site https://example.atlassian.net --email admin@example.com \
  --mapping-template /tmp/people-jira.json --yes-production
docker compose exec -T -e JIRA_API_TOKEN api node dist/cli.js import:confluence \
  --site https://example.atlassian.net --email admin@example.com \
  --mapping-template /tmp/people-confluence.json --yes-production
docker compose exec -T api cat /tmp/people-jira.json > people-jira.json
docker compose exec -T api cat /tmp/people-confluence.json > people-confluence.json
```

Both are dry runs: they write the template and nothing in Jalon. Then:

1. Merge the two `people` lists into one (Jira and Confluence do not see exactly the same people; keys are account ids, so a union is safe), take the `spaces` section from the Confluence template, and fill in the addresses and the targets. Leave `null` for anybody or anything you do not want.
2. Save the result as `mapping.json`, mode 600, outside any repository. It contains names and addresses.
3. Send it into the container. The api container has a read-only root file system, so `docker compose cp` fails (`container rootfs is marked read-only`). Stream the file into `/tmp`, which is writable:

```bash
docker compose exec -T api sh -c 'cat > /tmp/mapping.json' < mapping.json
```

`/tmp` in the container lives only while the container runs: after `jalon restart`, `jalon update` or a restore, send the file again. `jalon import jira|confluence -- <flags>` does this for you (it streams `--mapping` in, brings `--mapping-template` back, hands `--token-file` to the importer through its environment and removes its temporary directory); see [`import-jira.md`](import-jira.md#usage).

A map entry with an address that has no Jalon account stops the run before anything is written, so a dry run is the test of the file.

## 3. Rehearse on a scratch instance

Rehearse on a separate instance that nobody uses, never on production. You get the real timings, the real report and a chance to discard everything.

### Create the scratch instance

On the same server or another one, with other ports and another project name. Bind it to the loopback address so it is not reachable from outside:

```bash
./install.sh --from-source --yes --dir /opt/jalon-rehearsal --host localhost \
  --http-port 8090 --https-port 8091 --bind 127.0.0.1 \
  --project-name jalon-rehearsal --admin-email admin@example.com
```

(From a release, drop `--from-source`.) This is a plain-HTTP trial install, which is fine for a rehearsal and runs the API in development mode, so `--yes-production` is not needed there. Leave `SMTP_URL` empty on the scratch instance: otherwise the invitations you create for the mapping would be mailed to the people on your list.

Open the invitation it prints, set up the administrator, then **create the accounts of everybody in the mapping** (step 5 of the prerequisites), and any Jalon project a Confluence space will go into (the Jira import creates it).

If you want the scratch instance to look like production (the same accounts, the same settings), restore a production backup on it instead, following "On a second machine" in [`operations.md`](operations.md#on-a-second-machine), with `SMTP_URL` left empty.

### Dry runs

On the scratch instance, in this order. Time each one (`time` before the command, or write down the clock).

```bash
cd /opt/jalon-rehearsal
docker compose exec -T -e JIRA_API_TOKEN api node dist/cli.js import:jira \
  --site https://example.atlassian.net --email admin@example.com \
  --projects ABC,DEF --mapping /tmp/mapping.json
docker compose exec -T -e JIRA_API_TOKEN api node dist/cli.js import:confluence \
  --site https://example.atlassian.net --email admin@example.com \
  --mapping /tmp/mapping.json --versions 0
```

On a production stack add `--yes-production` to every importer run, dry runs included: the importers refuse to start when `NODE_ENV=production` without it.

Read the reports. They contain counts, keys, status and field names and mapping states, never titles or content:

- **Jira:** per project the tickets, comments, attachments (count and total size), links, epics and history entries; how each type, status and priority maps (a status that does not match an existing one is created); custom fields and what each becomes; the people seen and their mapping state; the rich-text kinds with no equivalent; anything that **blocks** the project (a key already used, a ticket number clash, an invalid key).
- **Confluence:** per space where it goes, pages read and kept, the depth of the tree, attachments with their size, **restricted pages** (and how many have every restricted person mapped), the macros with no equivalent counted by name, notes about links and tables, the spaces not imported and why.

Decide from the reports: which unmapped people matter, whether the unmatched statuses are acceptable, whether you want `--include-restricted`, `--include-archived` or `--versions N`.

**Restricted pages.** By default a page that is restricted in Confluence is left out, with its subtree, because Jalon would show it to everybody who can read the space. With `--include-restricted` it is imported and **everybody who can read the target space can read it**, and no restriction is created. Use the flag only for a space whose members are allowed to read everything in it, or restrict the pages by hand afterwards.

### Apply

```bash
docker compose exec -T -e JIRA_API_TOKEN api node dist/cli.js import:jira \
  --site https://example.atlassian.net --email admin@example.com \
  --projects ABC,DEF --mapping /tmp/mapping.json --apply
docker compose exec -T -e JIRA_API_TOKEN api node dist/cli.js import:confluence \
  --site https://example.atlassian.net --email admin@example.com \
  --mapping /tmp/mapping.json --apply
```

Run long imports in `tmux` or `screen`, so a dropped connection does not interrupt them. The commands print counts as they go. Each Jira project is written in one database transaction (a failure leaves no half project and removes the attachment files already stored for it). A Confluence space is written in two steps, structure first and bodies second, and is not one transaction; a failure marks the space failed and a re-run continues where it stopped.

Exit codes: 0 when every project or space was read (and written with `--apply`), 1 when one is blocked or failed or the run was refused, 2 for a usage error.

### What to check

Do all of it, and write the answers down. The rehearsal is where you find out what the real run will surprise you with.

1. **Counts.** The `--apply` output matches the dry run. Per Jira project, compare the number of tickets per status with Jira (a filter in Jira; the project's list in Jalon). Compare the number of attachments and their total size.
2. **A sample of tickets**, at least ten per project and including: a long description with formatting, a ticket with several attachments, one with links to other tickets, one with many comments, one with a long history, an epic with children, a ticket assigned to a person who left. Compare each against Jira side by side.
3. **People.** Mapped people appear as reporter, assignee, comment author and watcher. Unmapped ones leave empty fields and the attribution line. Mentions of mapped people are mentions.
4. **Attachments.** Open and download a few of each kind. Check the ones the report said it skipped (over the limit).
5. **A sample of pages**, at least ten per space and including: tables, images, code blocks, callouts, a page full of macros, a deep tree, a page with links to other pages and to tickets, a page the report flagged. Compare against Confluence.
6. **Flagged pages.** Open every page the report counted as flagged (plain text only, or cut) and decide whether the loss is acceptable.
7. **Restricted pages.** The ones left out are the ones the report listed. Decide who recreates them, and where.
8. **Links.** Page to page links resolve; page to ticket links resolve (Jira must have been imported first); links to anything not imported are plain text.
9. **Search.** Search for a word you know is in an imported comment, ticket and page.
10. **Numbers.** Create a new ticket in an imported project; its number follows the highest imported one.
11. **Sprints and versions.** Confirm what you lose and decide whether to recreate the current ones by hand at cutover.
12. **Access.** As an instance administrator, grant yourself a role on an imported project (`Administration`, "Projets de l'instance", self-grant) and on a standalone space, then add a member and check what they see. The grants are audited.
13. **Re-run.** Run the same `--apply` again: it must report nothing new. Then add a ticket in Jira and run it once more: only that ticket arrives, and a field you changed on an already imported ticket does not.
14. **Restore.** Take a `jalon backup` of the scratch instance and run `jalon restore --to-scratch` on it: the data you imported must come back.

### Time it

Write down, from the rehearsal: the duration of each dry run, of each apply, and of the grants and checks you did by hand. The window you need at cutover is the sum of these, plus the time to make Atlassian read-only, plus a margin. Twice the sum is a sensible margin, because production Atlassian may be slower than during the rehearsal and checks always find something. This guide has no timings of its own: they depend on your ticket count, your attachment volume and Atlassian's rate limits. The importers send 5 requests per second by default (`--rate`, up to 50).

Throw the scratch instance away when you are done: from its directory, `docker compose down -v`, then delete the directory. It removes its containers, networks and volumes, and nothing of production.

## Why the cutover is a single import for Jira

The Jira importer skips what it already imported and does not update a ticket once imported: a field, a status or a comment edit made in Jira after that ticket was imported is not carried over. So importing into production early, and "topping up" at the freeze, would leave every ticket changed in the meantime stale.

Therefore: **do not import Jira into production before the freeze.** Freeze Jira, then import once. A re-run after that is only to finish an interrupted run.

Confluence is different: a re-run updates a page whose Confluence version is newer, unless someone edited the page in Jalon after the import (those are left alone and listed, unless `--overwrite-edited`). You may import Confluence into production before the freeze and re-run it at the freeze, but only if nobody edits the imported pages in Jalon in between. Importing it all at the freeze is simpler.

## 4. The cutover

Names are for one team; adapt them. Times are relative to the freeze, T.

### Before the day

1. Rehearsal done twice if the first one found problems; every item of "What to check" is acceptable; the timings are written down.
2. `mapping.json` is final. Every person in it has a Jalon account. Mail works, or the invitation links are ready to hand out.
3. The access plan is written down: who gets which role on which project and space.
4. Production Jalon is healthy: `jalon doctor` shows no failure, the last backup is recent and verified, and no `jalon update` is planned during the window. Do not update Jalon during the cutover.
5. Announce the date, the start and the expected end of the freeze, what people may and may not do during it, and who to ask. Send it a week before and the day before.
6. Check the token still works and the account still sees every project and space. If you changed `ATTACHMENT_MAX_BYTES`, `jalon restart` has been done.
7. Note, in a safe place, the current permission schemes of Jira and the space permissions of Confluence: this is how you undo the freeze.

### During the window

| #   | Step                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | If it goes wrong                                                                                                                                                               |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **Announce that the freeze starts.** Stop new work in Jira and Confluence.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Nothing has changed. Postpone and tell people.                                                                                                                                 |
| 2   | **Make Jira and Confluence read-only.** Jira: in each imported project's permission scheme, remove the permissions that create or change content (create and edit issues, transition, comment, attach, delete) from every group, or move the projects to a scheme that has none. Confluence: in each space's permissions, remove add, delete and restrict for pages, comments and attachments. Then **test as an ordinary user** that nothing can be edited. Atlassian's own documentation has the current screens.                                                                                | Put back the permission schemes you noted. Atlassian is as before.                                                                                                             |
| 3   | **Back up Jalon** and verify it: `jalon backup`, then `jalon backup verify <directory>`. This is the state before the import.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Without a good backup, stop here and fix backups.                                                                                                                              |
| 4   | **Dry run both importers against production** (`--yes-production` on every run). Compare the reports with the rehearsal's. Differences are changes made since: understand them.                                                                                                                                                                                                                                                                                                                                                                                                                    | Nothing was written. Fix the mapping and repeat, or abort and lift the freeze.                                                                                                 |
| 5   | **Import Jira**: `import:jira ... --apply --yes-production`. Each project is one transaction.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | A failed project is not written; the others are. Fix the cause and run the same command again: it adds what is missing. Or `jalon restore` the backup of step 3 to start over. |
| 6   | **Import Confluence**: `import:confluence ... --apply --yes-production`, with the options you chose in the rehearsal.                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | A failed space is marked failed; run the same command again to continue. Or restore the backup of step 3.                                                                      |
| 7   | **Grant access.** The importers grant nobody anything, so **the instance administrator gives themself a role** first: for each imported project, `Administration`, "Projets de l'instance", self-grant (`POST /api/admin/projects/:projectId/self-grant` with `{"role":"project-admin"}`); for each standalone space the same in the space list (`POST /api/admin/spaces/:spaceId/self-grant`). The Jira project lead is recorded as the project lead when mapped, but that is not a grant. Then add the members and groups of the access plan to each project and space. Self-grants are audited. | Grants can be removed one by one. They are not data loss.                                                                                                                      |
| 8   | **Spot checks** on production: the checks of the rehearsal, shortened: counts per project against Jira, ten tickets, ten pages, a search, a new ticket's number, one person per role who signs in and sees what they should.                                                                                                                                                                                                                                                                                                                                                                       | If the data is wrong, restore the backup of step 3 (this discards the import and the grants) and rethink. Atlassian is still read-only and intact.                             |
| 9   | **Back up again** and verify: `jalon backup`, `jalon backup verify`. This is the state after a good import, before anyone has worked in Jalon: the last cheap point of return.                                                                                                                                                                                                                                                                                                                                                                                                                     |                                                                                                                                                                                |
| 10  | **Open Jalon to everybody**: send the day-one message (below) with the address and the invitation links if no mail goes out. Recreate by hand the current sprints, versions and boards you decided to keep. From now on Jalon is the system of record.                                                                                                                                                                                                                                                                                                                                             | See the point of no return below.                                                                                                                                              |
| 11  | **Redirect people.** Replace bookmarks and links in wikis, chat topics, GitLab references, CI jobs and READMEs. Put a message on the Atlassian sites saying where work now happens (a banner or an announcement). Disconnect integrations that write to Jira.                                                                                                                                                                                                                                                                                                                                      |                                                                                                                                                                                |
| 12  | **Watch**: `jalon doctor` the same day and the next; look at `jalon logs api` for errors; answer questions fast.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |                                                                                                                                                                                |

### The point of no return

Until people start working in Jalon, you can go back: restore the backup of step 3 or 9, lift the read-only state of Atlassian and carry on there. Once people have created and changed tickets and pages in Jalon, going back means losing that work or re-keying it by hand: **there is no export from Jalon to Atlassian**. Decide before step 10 who may say "go back", and until when (for example: end of the first day, if nothing important was written).

### After the cutover

1. **Keep Atlassian read-only for a period** (four to eight weeks is common) so that people can look things up, and so you can compare when something in Jalon looks wrong. Keep your Atlassian subscription for that time.
2. **Late additions.** If something was missed, you can re-run the importers. The Jira importer adds only what is new; it does not touch tickets imported before. The Confluence importer leaves pages edited in Jalon alone.
3. **Export, then close.** Before you close the site, take Atlassian's own full exports (Jira's site backup, Confluence's space exports) and store them as an archive, encrypted, with your other long-term records. Read Atlassian's terms about what happens to the data when a subscription ends. Then close the site or let it lapse.
4. **Keep the evidence**: the final dry-run and apply outputs (they contain counts and keys, not content), the mapping file, the backups of steps 3 and 9.
5. Run the drill again: `jalon restore <latest backup> --to-scratch`. The imported data now belongs to your backups.

## 5. Rollback at each stage, in one place

| Stage                                       | What changed                                      | How to go back                                                                                                                                          |
| ------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preparation and rehearsal                   | Nothing in production, nothing in Atlassian       | Delete the scratch instance.                                                                                                                            |
| Announced, not frozen                       | Nothing                                           | Say the date moves.                                                                                                                                     |
| Atlassian read-only                         | Permission schemes of Jira and Confluence         | Restore the schemes you noted. Do this first if you abandon the cutover.                                                                                |
| Backup taken, dry runs done                 | Nothing in Jalon                                  | Nothing to undo.                                                                                                                                        |
| Imports running or finished                 | Jalon holds imported projects, spaces and files   | Re-run the same command to finish an interrupted run. To discard: `jalon restore <backup of step 3> --yes`, which also restores the attachments volume. |
| Access granted                              | Role bindings, audited                            | Included in the restore above, or removed one by one.                                                                                                   |
| Backup after import taken, nobody works yet | Nothing more                                      | `jalon restore <backup of step 9>` brings back the imported, granted state.                                                                             |
| People work in Jalon                        | Jalon has the only copy of new work               | Point of no return. Going back loses or re-keys that work.                                                                                              |
| Atlassian closed                            | Atlassian data is gone after its retention period | Only your exports remain. Do not close before you have them and have stopped needing the lookups.                                                       |

## 6. What to tell users on day one

A short message, in the language of your team, with the address of Jalon. Cover:

- **Where.** `https://jalon.example.com`. The old Atlassian sites are read-only and will close on a date you give.
- **Signing in.** Accounts exist by invitation: use the link you were sent (valid for three days; ask an administrator for a new one if it expired). You choose a password and set up a second factor: an authenticator app or a passkey. **Save the recovery codes.** If you have a GitLab sign-in on your instance, say so. Without a second factor you cannot sign in; someone who loses theirs asks an administrator for a reset.
- **Language.** The interface is in French.
- **What is the same.** Project keys and ticket numbers: `ABC-12` is still `ABC-12`. Comments, attachments, links and history came across, with their dates.
- **What is named differently.** A Jira issue is a ticket; a Jira project is a project; a Confluence space is either the knowledge base of a project or a standalone space; Confluence labels are the last line of a page ("Étiquettes : ..."); Jira statuses and types were matched by name to Jalon's defaults (À faire, En cours, Terminé; Tâche) and new ones were created when no match existed.
- **What did not come across.** Sprints, versions, components, boards and dashboards, saved filters, automation rules, work logs, Confluence comments, blog posts and page restrictions (and the restricted pages, if you left them out). Say which of those you recreated and which people must redo.
- **Authorship.** Where a person had no Jalon account at import time, the text starts with "Importé de Jira, auteur : ..." instead of a real author.
- **Who has access.** Project and space access was set by an administrator after the import; someone who cannot see a project asks its administrator.
- **Old links.** Bookmarks and links to the Atlassian sites still point there, read-only; the Jalon address of a ticket or page is new.
- **Who to ask,** and where problems are reported during the first weeks.
