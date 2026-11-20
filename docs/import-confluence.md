# Importing from Confluence

`cli import:confluence` reads a Confluence Cloud site through its REST API and creates the matching document spaces, page trees, page bodies, attachments and images in Jalon. It is meant for an administrator who is leaving Confluence. It only reads from Confluence, never writes to it, never creates user accounts, never grants access to anybody and never sends mail. It is the sibling of the [Jira importer](import-jira.md) and works the same way.

For the whole path from Jira and Confluence to Jalon (preparation, rehearsal, cutover checklist, rollback), see [Migrating from Atlassian](migrating-from-atlassian.md).

By default the command is a **dry run**: it reads everything, prints a report and writes nothing. Nothing is written to Jalon until you add `--apply`.

## Before you start

- A Confluence Cloud site and an account that can view the spaces you want to import.
- An [API token](https://id.atlassian.com/manage-profile/security/api-tokens) for that account. The token is read from the environment variable `CONFLUENCE_API_TOKEN` (or `JIRA_API_TOKEN`, since one Atlassian token serves both sites) or from a file given with `--token-file`. It is never accepted as an option value and never printed.
- The people who appear in Confluence (authors, people mentioned) should already have an account in Jalon if you want their work attributed to them. Invite them first; any account status works, including invited and deactivated ones.
- For a space that goes into the knowledge base of a project, the project must already exist in Jalon (for example created by the [Jira import](import-jira.md)).
- A database backup. Importing into a database you care about is a write you should be able to undo.

## Usage

```bash
export CONFLUENCE_API_TOKEN='...'
pnpm --filter @jalon/api cli import:confluence \
  --site https://your-site.atlassian.net \
  --email you@example.com \
  --mapping ./mapping.json
```

On a production installation, run it through the control script, from any directory:

```bash
/opt/jalon/jalon import confluence -- --site https://your-site.atlassian.net --email you@example.com \
  --mapping ./mapping.json --token-file ./confluence-token
```

`jalon import` runs the importer in the `api` container and takes the same options. It differs from running the importer by hand in three ways:

- `--mapping`, `--mapping-template` and `--token-file` name files **on the machine where you type the command**. The mapping file is streamed into a private directory of the container's `/tmp`; a mapping template is written there, then copied back to the path you gave. The directory is removed when the run ends, also after a failure.
- The token is read from `--token-file` (or from `CONFLUENCE_API_TOKEN` or `JIRA_API_TOKEN` in your shell) and handed to the importer through its environment. It is never written to a file in the container, never put on a command line and never printed.
- A production `api` (`NODE_ENV=production`) refuses to start the importer without `--yes-production`, **dry runs included**. Without `--apply`, `jalon import` adds the flag for you; with `--apply` you must type it yourself.

Doing it by hand is the same thing in more steps. The root file system of the `api` container is read-only, so `docker compose cp` into it fails (`container rootfs is marked read-only`); `/tmp` is writable, and a file is streamed into it:

```bash
cd /opt/jalon
docker compose exec -T api sh -c 'cat > /tmp/mapping.json' < mapping.json
read -rs CONFLUENCE_API_TOKEN; export CONFLUENCE_API_TOKEN
docker compose exec -T -e CONFLUENCE_API_TOKEN api node dist/cli.js import:confluence \
  --site https://your-site.atlassian.net --email you@example.com --mapping /tmp/mapping.json --yes-production
docker compose exec -T api rm -f /tmp/mapping.json
```

Do not put a token file in the container by hand: `/tmp` lives as long as the container, and nothing removes the file for you.

| Option                    | Meaning                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `--site URL`              | The Atlassian site, for example `https://your-site.atlassian.net`. HTTPS is required.                                     |
| `--email ADDRESS`         | The account the token belongs to.                                                                                         |
| `--token-file FILE`       | Read the token from this file instead of the environment.                                                                 |
| `--mapping FILE`          | The mapping file: people and spaces (see below).                                                                          |
| `--mapping-template FILE` | Write a mapping file that lists every person seen and every importable space, each set to `null`.                         |
| `--spaces KEY,KEY`        | Read only these Confluence spaces. Default: every space the mapping file names.                                           |
| `--include-archived`      | Also import archived spaces. Without it they are skipped and counted.                                                     |
| `--include-restricted`    | Also import pages that are restricted in Confluence. Their restrictions are NOT applied (see "Restricted pages").         |
| `--overwrite-edited`      | Update a page even if it was edited in Jalon after the import. Without it such pages are left alone, counted and listed.  |
| `--versions N`            | Keep the N latest earlier versions of each page as Jalon page versions (default 0: the current version only, at most 50). |
| `--rate N`                | Requests per second sent to Confluence (default 5, at most 50).                                                           |
| `--apply`                 | Write to Jalon. Without it the command is a dry run.                                                                      |
| `--yes-production`        | Required when `NODE_ENV=production`, for every run, dry runs included. `jalon import` adds it to a dry run.               |

Exit codes: 0 when every space was read (and written with `--apply`), 1 when a space is blocked or failed or the run was refused, 2 for a usage error.

## The mapping file

One JSON file with two sections. It is the same file as the Jira importer reads: `import:jira` takes its `people` section and ignores `spaces`, so one file can serve both commands. (A flat object of account ids, the older Jira form, is still read by both commands as the people list.)

```json
{
  "people": {
    "5b10a2844c20165700ede21g": "alice@example.com",
    "712020:0a1b2c3d-0000-0000-0000-000000000000": "bob@example.com",
    "5b10ac8d82e05b22cc7d4ef5": null
  },
  "spaces": {
    "TEAM": { "project": "ABC" },
    "DOCS": { "key": "WIKI", "name": "Documentation", "description": "Optional text" },
    "OLD": null
  }
}
```

**People.** Each key is an Atlassian account id; each value is the email address of an existing Jalon user, or `null` to leave that person unmapped. Addresses are matched case-insensitively; an address with no Jalon user stops the run before any page is read. A mapped person becomes the page author, the last editor of the current version, the author of an earlier version or of an attachment, and a Confluence mention of them becomes a Jalon mention. An unmapped person leaves the field empty, and a mention of them becomes their display name as plain text.

**Spaces.** Each key is a Confluence space key, as written in Confluence (case matters). The value says where the space goes:

- `{ "project": "ABC" }`: into the knowledge base of the existing Jalon project `ABC`, which uses the project's own access. A project that does not exist blocks the space.
- `{ "key": "WIKI", "name": "..." }`: into a standalone space with that key and name. It is created when the key is free; an existing standalone space with that key is reused. A key that belongs to a project blocks the space (map it with `project` instead).
- `null`: not imported.

A space that the file does not name is **not imported** and is listed in the report: nothing is imported that the mapping does not name. Two spaces cannot go to the same target. **Personal spaces are never imported**, whatever the file says: they are counted in the report and nothing else.

To build the file, run a dry run with `--mapping-template FILE`. The template lists the people seen, in the order of the report, and every importable space, all set to `null`; fill in what you want.

## The dry run report

For each space the report shows where it goes, the number of pages read and kept, the depth of the tree, how many pages would be created, updated or left alone, the attachments to import with their total size, the folders found, the restricted pages and folders, the macros that have no equivalent with a count per macro name, and notes (links that could not be kept, tables flattened, pages kept as plain text, attachments skipped). It then lists the spaces that are not imported and why, and the people seen in Confluence with their mapping state.

The report contains counts, space keys, Confluence page ids (for restricted and edited pages), macro names, and for people only the display name and the mapping state. Page titles and content are never printed.

A space is **blocked** when its target project does not exist in Jalon, or when the key of a standalone space belongs to a project. With `--apply`, a blocked space is skipped and the others are imported.

## What is imported

| Confluence                        | Jalon                                                                                                                                                                                                                                                |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Space                             | The knowledge base of a project, or a standalone space (see the mapping file). A standalone space created by the import has no member.                                                                                                               |
| Page tree                         | The same tree: parents before children, siblings in the Confluence order. Titles are kept (Jalon has no unique-title rule). A page whose parent is not read (an archived page, a folder the site does not return) is placed at the root and counted. |
| Folders                           | Real Jalon folders (kind `folder`) with their title and position among their siblings, and the pages and folders below them in place. A folder has no body, attachments or versions. See "Folders" below.                                            |
| Page body                         | A page document, converted from the Confluence storage format (see below), written through the same collaborative-editing path as any edit.                                                                                                          |
| Current version                   | The page's last-edited date and last editor are those of the current Confluence version; the creation date and the author are those of the page.                                                                                                     |
| Earlier versions (`--versions N`) | Jalon page versions, oldest first, labelled `Confluence v3, 2024-02-01`, with the Confluence author when mapped.                                                                                                                                     |
| Labels                            | A last paragraph: `Étiquettes : alpha, beta` (pages have no labels).                                                                                                                                                                                 |
| Attachments                       | Downloaded with the token and stored by the attachment storage, with its size limit and type detection from the file content. A file over the limit or no longer served is skipped and counted.                                                      |
| Images                            | An image of the page that is a common raster image (PNG, JPEG, GIF, WebP) becomes an image node pointing at the imported attachment of the same page. An external image address becomes a link.                                                      |

### Folders

The Confluence Cloud REST API v2 reads one folder at a time (`GET /wiki/api/v2/folders/{id}`, its `direct-children`, its `restriction-state` and its `permissions`) and has no call that lists the folders of a space. The import finds them from what it can list: the folder ids named as the parent of a page (`parentType: folder`), then the chain of parent folders above each one, then the direct children of every folder found, which brings in empty sub-folders.

- A folder is created once, as a Jalon folder in the right place, and recorded with its Confluence id. A later run finds it and neither creates it again, nor renames it, nor moves it, whatever changed in Confluence.
- A folder that the site does not return (403 or 404), that is not current, or that belongs to another space is not read; its pages go to the root and the report counts them.
- A restricted folder follows the rule of a restricted page: it is skipped with everything below it, unless `--include-restricted` (the restriction itself is never applied). The report counts restricted folders next to restricted pages.
- An empty folder directly under a page, or at the root of the space, is not found: nothing names it as a parent and no call lists it.
- Pages imported by an earlier run that placed them at the root are not moved under their folder (moves are not re-applied).

### Body conversion

| Confluence storage format                             | Jalon page document                                                                                          |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| paragraphs, headings, quotes, rules, line breaks      | the same (heading levels above 3 become 3)                                                                   |
| bold, italic, strikethrough, inline code              | the same marks (underline, colour, sub and superscript are dropped, the text is kept)                        |
| bullet, numbered and task lists                       | the same, nested lists kept                                                                                  |
| `code`, `noformat` macros and `pre`                   | code block (language kept when it is a plain word)                                                           |
| `info`, `note`, `warning`, `tip`, `panel` macros      | callout of kind `info`, `note`, `warning`, `success`, `note`; the macro title becomes a bold line            |
| tables                                                | tables with header cells and merged cells; beyond the supported size the table becomes one text line per row |
| external links                                        | links (only `http`, `https`, `mailto`)                                                                       |
| link to another imported page (title or address)      | page reference, resolved once every page is known; a link to a page not imported becomes plain text          |
| Jira issue macro, link to `/browse/KEY-1` on the site | ticket reference when the ticket exists in Jalon, otherwise the key as plain text                            |
| mentions                                              | Jalon mention when the person is mapped, otherwise the display name as text                                  |
| emoticons, dates, status macro                        | text                                                                                                         |
| layout, section, column, expand macros                | their content is kept in place                                                                               |
| every other macro (`toc`, `chart`, ...)               | the text of its body, counted by macro name in the report                                                    |

The converted document is checked by the same validator as every Jalon page. A page whose converted document is still refused (too deep or too large) is imported with its plain text only, or cut with a final note, and the report counts such pages as flagged: they are never dropped silently.

## What is not imported

- Personal spaces (never), archived spaces (unless `--include-archived`), system and sample spaces.
- Blog posts, comments, inline comments, page properties, likes, watchers, whiteboards, databases, templates, space permissions and space settings.
- Earlier versions of attachments, attachment comments, and attachments over the size limit.
- People, groups and restrictions: no account is created, no member is added, no restriction is created.
- Pages in the trash or archived individually.

## Restricted pages

Confluence page restrictions are reported and **not applied**: the importer creates no restriction in Jalon. Because a page imported into a space is visible to everyone who can read that space, a page that is restricted in Confluence is, by default, **not imported**, and neither is its subtree (a restriction applies to everything under the page). The report counts them and says, for each space, how many have every restricted person mapped. A page whose restrictions cannot be read is treated as restricted.

With `--include-restricted` such pages are imported like the others, and the report lists each one by its Confluence page id. Consequence: **everyone who can read the target space can then read those pages**, including people who could not read them in Confluence. Before using the flag, make sure the target space is only open to people who may read them, or add the restrictions by hand in Jalon after the import (page restrictions are set per page in the interface, and apply to the subtree).

## Applying

```bash
pnpm --filter @jalon/api cli import:confluence --site https://your-site.atlassian.net --email you@example.com --mapping ./mapping.json --apply
```

Page content in Jalon is written only through the collaborative-editing module, so an import is not one database transaction. A space is written in two steps: first its structure (the space, the pages, the attachments), then the page bodies, once every page of the run is known so that links between pages resolve. A failure stops at the page or file in cause, prints a safe message and marks the space failed; the other spaces are not affected, and re-running the command picks up where it stopped without duplicating anything. The command prints progress as counts only.

## Re-running

An external reference is recorded for every imported space, page and attachment, together with the Confluence version number that was written and the page's last-edited date at that moment. Running the command again:

- creates the pages and attachments that are new in Confluence, and never duplicates anything;
- updates a page (title and body) only when its Confluence version number is newer than the imported one;
- leaves a page alone, and lists it by Confluence page id, when it was edited in Jalon after the import, unless `--overwrite-edited` is given;
- does not move or reorder pages already imported, does not delete pages that were deleted in Confluence, and does not update attachments already imported.

## After the import

1. Compare the dry run report with the `--apply` output: the counts should match.
2. **Self-grant access to the new spaces.** The importer grants nobody anything, so a standalone space it created has no member: an instance administrator opens the space list in the administration, grants themself a role on the space (the grant is audited), then adds the members. A space imported into a project knowledge base follows the project's access.
3. Open the pages the report counted as flagged (kept as plain text or cut) and check them against Confluence.
4. If you used `--include-restricted`, review who can read those pages (see "Restricted pages").
5. Open a few pages with images, tables, macros and links, and search a word from an imported page.
6. People who were not mapped have empty authorship: map them in the file and re-run with `--overwrite-edited` only if you accept replacing pages edited in Jalon.

## Security notes

- The token is never part of a URL, an error message or the output. It is sent only to the site given by `--site`; any other address is refused, and attachment downloads follow redirects only over HTTPS and without the token.
- Every response is checked against the expected shape; a response that differs is reported by field name, never by value.
- Keep the mapping file, the token file and the saved reports outside the repository.
