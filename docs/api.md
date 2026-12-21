# Public API

Jalon has an HTTP API for your own tools: scripts, CI jobs and internal applications. It reads and writes tickets and pages. It is version 1, served under `/api/v1`, and described by an OpenAPI 3.1 document.

Service accounts and their tokens are managed in Administration > **Comptes de service**. The steps below do the same through the administration API, for scripted setups.

Everything below uses `https://jalon.example.com` as the address of your instance.

AI assistants and agent workflows do not need to call this API by hand: the same tokens work with the [MCP server](mcp.md) at `/api/mcp`, which gives them Markdown tools over the same data and the same rules.

## How access works

- **Only service accounts hold tokens.** A service account is an account for a tool, not a person. It never signs in, has no password, and belongs to no group. People keep using the web interface.
- **A service account holds roles on projects and standalone spaces**, exactly like a person. It never holds an instance-wide role, and it cannot be put in a group, on a page restriction, be assigned a ticket or be mentioned. It receives no notification.
- **A token can do what its account can do, never more.** Every request goes through the same permission checks and visibility filters as the web interface. A project, a space or a page the account cannot read answers `404`, as if it did not exist: this includes standalone spaces and pages with a view restriction, even when the account is a project administrator. A token can also be narrowed to fewer permissions, projects and spaces than its account holds.
- **Writes show the service account as the author**: in ticket history, comments, page authors, page versions, notifications and the audit log.

## Create a service account and a token

An instance administrator (the `instance.service_accounts.manage` permission) manages service accounts. The administration routes belong to the web interface: they take the browser session cookie and the CSRF header, not a token. Replace `$SESSION` by the value of your session cookie, and `jalon_sid` by its name (`__Host-jalon_sid` in production, see [configuration](configuration.md)).

```sh
BASE=https://jalon.example.com
ADMIN="-H Cookie:jalon_sid=$SESSION -H X-Jalon-CSRF:1 -H Origin:$BASE -H Content-Type:application/json"

# 1. The account
curl $ADMIN -X POST $BASE/api/admin/service-accounts \
  -d '{"name":"Release bot","description":"Closes tickets from CI"}'

# 2. A role on a project (or {"spaceId": ..., "role": "space-member"} for a standalone space)
curl $ADMIN -X POST $BASE/api/admin/service-accounts/$ACCOUNT_ID/grants \
  -d '{"role":"project-member","projectId":"'$PROJECT_ID'"}'

# 3. A token: a name, an expiry (required, one year at most), and an optional narrowing
curl $ADMIN -X POST $BASE/api/admin/service-accounts/$ACCOUNT_ID/tokens \
  -d '{"name":"ci","expiresAt":"2027-06-30T00:00:00Z","permissions":["project.read","issue.create"]}'
```

The grant follows the no-escalation rule: you can only give a role whose permissions you hold yourself on that project or space. An instance-wide role is refused.

The last call answers with the token, once:

```json
{
  "id": "...",
  "name": "ci",
  "prefix": "jln_",
  "lastFour": "9fKq",
  "token": "jln_...",
  "state": "active"
}
```

Copy the `token` now. Jalon keeps only a hash of it and never shows it again. A token looks like `jln_` followed by 49 characters. Keep it like a password: in a secret store, never in a repository.

`permissions`, `projects` and `spaces` are optional and can only remove rights: the token gets the permissions of the account, limited to those listed, on the projects and spaces listed. Narrow a token to what its tool needs.

`projects` and `spaces` form one target. As soon as either is given, the other, when absent, is empty: a token limited to `spaces: [S]` reaches no project, and a token limited to `projects: [P]` reaches no standalone space. A project's knowledge base follows its project. A token that carries neither keeps every project and space of the account. The caller creating a token must hold, on each project and space the token reaches, every key the account's role there gives (after any `permissions` limit); otherwise the request is a `403`. The same holds for reactivating the account.

Other administration routes: list (`GET /api/admin/service-accounts`), rename or describe (`PATCH`), `deactivate` and `reactivate`, `DELETE` (refused while the account has active tokens, unless `?force=true`, which revokes them), the grants (`GET`, `POST`, `DELETE .../grants/:id`) and the tokens (`GET .../tokens`, `DELETE .../tokens/:id` to revoke). The token list shows the name, the last four characters, the expiry, the narrowing, when and from which address it was last used (written at most once a minute), and its state: `active`, `revoked` or `expired`.

Revoking a token, or deactivating its account, stops it at once. Creating and changing accounts, grants and tokens is recorded in the audit log (never the token itself).

## Authentication

Send the token in the `Authorization` header:

```sh
curl -H "Authorization: Bearer $TOKEN" https://jalon.example.com/api/v1/projects
```

- Only `Authorization: Bearer <token>` is read. The session cookie never authenticates a request to `/api/v1`: a request with a cookie and no token is a `401`.
- A token is read only under `/api/v1` and on the [MCP server](mcp.md) at `/api/mcp`. Anywhere else (including `/api/admin`) it is ignored, and the route answers as for an anonymous caller.
- The tokens of assistants that people connect under their own account (prefix `jlp_`, see [the MCP guide](mcp.md)) work on `/api/mcp` only: `/api/v1` answers `401` to them.
- No CSRF header is needed on `/api/v1`, because no cookie is ever accepted there.
- A missing, malformed, unknown, revoked or expired token, or one whose account is deactivated, answers the same `401`.

## Requests and responses

- JSON in and out (`Content-Type: application/json`). Dates and instants are ISO 8601 strings in UTC; due dates are `YYYY-MM-DD`.
- Rich text (ticket descriptions, comments, page content) is the editor's document JSON. The server validates it and refuses an invalid document as a whole.
- A project is designated by its id or its key (`PROJ`), a ticket by its key (`PROJ-12`). Spaces and pages are designated by id.
- Field names are stable. Responses only contain the documented fields.

## Pagination

List routes answer `{ "items": [...], "nextCursor": "..." | null }`. Pass `limit` (1 to 100, default 50) and `cursor`:

```sh
curl -H "Authorization: Bearer $TOKEN" "https://jalon.example.com/api/v1/tickets?limit=20"
curl -H "Authorization: Bearer $TOKEN" "https://jalon.example.com/api/v1/tickets?limit=20&cursor=$NEXT"
```

A cursor is opaque. Search and the transition list are bounded: they answer `nextCursor: null`.

## Errors

Every error has the same body:

```json
{
  "error": {
    "status": 409,
    "reason": "stale",
    "message": "The request conflicts with the current state of the resource."
  }
}
```

`reason` is a stable code to branch on; `message` is for people.

| Status | Reasons                                                                                                           | Meaning                                                           |
| ------ | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 400    | `invalid_request`                                                                                                 | The request does not match the schema (a body, a query, an id)    |
| 401    | `unauthenticated`                                                                                                 | No valid token                                                    |
| 403    | `forbidden`                                                                                                       | The token can read the resource but does not hold the permission  |
| 404    | `not_found`                                                                                                       | Unknown, or not readable by the token                             |
| 409    | `stale`, `page_stale`, `transition_not_allowed`, `page_cycle`, `page_has_children`, `idempotency_key_reused`, ... | The request conflicts with the current state; the reason says how |
| 429    | `rate_limited`                                                                                                    | Too many requests: wait `Retry-After` seconds                     |

## Editing safely: versions

A ticket carries a `version`. Send it back with an edit or a transition; if the ticket changed since you read it, you get `409 stale` and read it again. A page carries `updatedAt`: send it as `baseUpdatedAt` when replacing its content to refuse overwriting a newer edit.

## Idempotency

Creations (tickets, comments, pages, page comments) honour an `Idempotency-Key` header (up to 255 printable characters). Within 24 hours, the same key with the same request returns the first result without creating anything else; the same key with another request is a `409 idempotency_key_reused`. A request that failed frees its key.

```sh
curl -X POST -H "Authorization: Bearer $TOKEN" -H "Idempotency-Key: build-4821" \
  -H "Content-Type: application/json" \
  -d '{"typeId":"'$TYPE_ID'","title":"Nightly build failed"}' \
  https://jalon.example.com/api/v1/projects/PROJ/tickets
```

## Rate limits

Requests are counted per token and per address, in one-minute windows. Every response carries `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` (seconds); a refused request is a `429` with `Retry-After`. Failed authentications are limited per address: past the limit, even a valid token is refused from that address for a while.

## What is in version 1

| Area                 | Routes                                                                                                                                                                                                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Projects             | `GET /projects`, `GET /projects/{project}`                                                                                                                                                                                                                                                         |
| Tickets              | `GET /tickets` (filters: `project`, `status` (ids or names), `category`, `type`, `priority`, `assignee`, `label`, `updatedSince`, `updatedBefore`, `dueBefore`, `dueAfter`, `q`, `archived`; `sort` and `order`), `GET /tickets/{key}`, `POST /projects/{project}/tickets`, `PATCH /tickets/{key}` |
| Workflow             | `GET /tickets/{key}/transitions`, `POST /tickets/{key}/transitions` (a ticket with open sub-tasks answers `409 subtasks_not_done`; send `confirmSubtasks: true` to move them too)                                                                                                                  |
| Comments             | `GET /tickets/{key}/comments`, `POST /tickets/{key}/comments`                                                                                                                                                                                                                                      |
| Links                | `GET /tickets/{key}/links`, `POST /tickets/{key}/links`, `DELETE /tickets/{key}/links/{linkId}`                                                                                                                                                                                                    |
| Attachments          | `GET /tickets/{key}/attachments`, `GET /tickets/{key}/attachments/{id}/content`                                                                                                                                                                                                                    |
| Versions and sprints | `GET /projects/{project}/versions[/{id}]`, `GET /projects/{project}/sprints[/{id}]`                                                                                                                                                                                                                |
| Search               | `GET /search?q=...&kind=issue\|page\|all`                                                                                                                                                                                                                                                          |
| Spaces               | `GET /spaces`, `GET /spaces/{id}`, `GET /spaces/{id}/pages` (the page tree)                                                                                                                                                                                                                        |
| Pages                | `GET /pages/{id}` (`?format=markdown` for Markdown), `GET /pages/{id}/children`, `POST /spaces/{id}/pages`, `PATCH /pages/{id}` (title, icon, icon colour, kind), `POST /pages/{id}/move`, `POST /pages/{id}/archive`, `POST /pages/{id}/restore`, `PUT /pages/{id}/content`                       |
| Page comments        | `GET /pages/{id}/comments`, `POST /pages/{id}/comments`                                                                                                                                                                                                                                            |
| Description          | `GET /openapi.json`                                                                                                                                                                                                                                                                                |

A page has a `kind`, `page` or `folder`, and an optional `icon` and `iconColor` chosen from a fixed list (see `openapi.json`). A folder has no content: reading it returns an empty document, and writing its content, reading it as Markdown, or using its versions, comments and attachments answers 409 with the reason `page_is_folder`. Creating a page with `"kind": "folder"` and `PATCH` with `"kind": "folder"` (409 `page_not_empty` when the page has content, comments, attachments or versions) are the only ways to get one. Folders appear in the tree and the children lists like pages; they never produce webhook events.

A ticket carries `parent` (its epic, or for a sub-task the ticket it belongs to), `type.isSubtask` and `subtaskCount`. To create a sub-task, give a type whose `isSubtask` is true (see `GET /projects/{project}`) and `parentId` in the body of `POST /projects/{project}/tickets`; the parent is a ticket of the same project that is neither an epic nor a sub-task, and the sub-task takes the sprint and version of its parent unless the body names others. `GET /tickets` lists sub-tasks like any ticket.

An epic can carry a badge colour, `epicColor`, a name from a fixed palette of twelve (`accent`, `info`, `ok`, `warn`, `danger`, `neutral`, `orange`, `olive`, `teal`, `sky`, `violet`, `magenta`) or null. Every ticket shows it read-only, and `parent.epicColor` repeats the colour of the parent epic. `POST /projects/{project}/tickets` and `PATCH` on a ticket accept it only when the type is an epic (another type answers 400); changing an epic to another type clears it.

**Archived tickets.** A ticket in a done status can be archived (by hand, in bulk, or automatically after a delay chosen per project). `GET /tickets` leaves archived tickets out unless `archived=only` or `archived=all` is given. `GET /tickets/{key}` always answers and carries `archivedAt` (`null` for an active ticket). An archived ticket is read-only: `PATCH`, transitions, comments, links and attachments answer `409 issue_archived` until it is restored from the web interface. Archiving and restoring are not part of version 1.

**Finding a ticket by number.** `q` on `GET /tickets` and `q` on `GET /search` accept a bare number (`104`, `#104`) or a key written loosely (`PROJ-104`, `proj 104`, `PROJ104`). A bare number finds the ticket with that number in every project the token can read, ranked before the text matches; `context` (a project id, on `GET /search`) lists that project's ticket first. A moved ticket is found by its old key too. A number that exists only in a project the token cannot read finds nothing, exactly like a number that does not exist. Each search hit carries `archived`.

**Links.** `POST /tickets/{key}/links` takes `{"type": "blocks" | "relates" | "duplicates" | "clones", "targetKey": "PROJ-13"}` and links the ticket of the route (the source) to the target. The token needs the right to edit the source and to read the target; an unknown target and a target in an unreadable project answer the same `400`; a link that exists answers `409 link_exists`. `GET` lists the links in both directions with `relation` read from the ticket of the route (`blocks`, `blocked_by`, `relates`, `duplicates`, `duplicated_by`, `clones`, `cloned_by`); the other ticket is `null` when its project cannot be read.

Not in version 1: administration, members and grants, page restrictions, page relations and favourites, workflow and custom field settings, the GitLab link, page history and versions, attachment upload, deleting tickets or comments, outgoing webhooks (see [webhooks](webhooks.md)).

## Examples

```sh
API=https://jalon.example.com/api/v1
AUTH="Authorization: Bearer $TOKEN"
JSON="Content-Type: application/json"

# Open tickets of a project assigned to nobody, updated this week
curl -H "$AUTH" "$API/tickets?project=PROJ&assignee=none&updatedSince=2026-11-09T00:00:00Z"

# Tickets in progress that nobody touched since the start of the month, oldest change first
curl -H "$AUTH" "$API/tickets?project=PROJ&category=in_progress&updatedBefore=2026-12-01T00:00:00Z&sort=updated&order=asc"

# The same, by status name
curl -H "$AUTH" "$API/tickets?project=PROJ&status=In%20progress&status=Review"

# Read one ticket (note its "version")
curl -H "$AUTH" $API/tickets/PROJ-12

# Change its title, sending the version back
curl -X PATCH -H "$AUTH" -H "$JSON" -d '{"version":3,"title":"New title"}' $API/tickets/PROJ-12

# Move it along the workflow
curl -H "$AUTH" $API/tickets/PROJ-12/transitions
curl -X POST -H "$AUTH" -H "$JSON" -d '{"transitionId":"'$TRANSITION_ID'","version":4}' $API/tickets/PROJ-12/transitions

# Comment, mentioning a person (the document JSON of a paragraph with a mention)
curl -X POST -H "$AUTH" -H "$JSON" $API/tickets/PROJ-12/comments -d '{
  "body": {"type":"doc","content":[{"type":"paragraph","content":[
    {"type":"text","text":"Deployed, "},
    {"type":"mention","attrs":{"userId":"'$USER_ID'","label":"Camille"}}]}]}}'

# Create a page with content, then read it as Markdown
curl -X POST -H "$AUTH" -H "$JSON" $API/spaces/$SPACE_ID/pages -d '{
  "title":"Release notes",
  "content":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Hello"}]}]}}'
curl -H "$AUTH" "$API/pages/$PAGE_ID?format=markdown"

# Search tickets and pages
curl -H "$AUTH" "$API/search?q=deployment&kind=all"
```

## The OpenAPI description

`GET /api/v1/openapi.json` (with a token) serves an OpenAPI 3.1 description of this API. The same document is in the repository as [`api/openapi.json`](api/openapi.json). It is built from the schemas that validate requests and responses, and a test fails when the file and the code disagree. After changing the API, regenerate it with:

```sh
pnpm --filter @jalon/api openapi
```

Point a client generator or an API explorer at the file or at the route.

## Operating notes

- Give each tool its own account and token, narrowed to what it needs, with the shortest expiry that works. Rotate by creating a new token, switching the tool, then revoking the old one.
- Revoke a token the moment it may have leaked. Deactivating the account stops all its tokens, and reactivating it brings them back.
- Behind a reverse proxy, set `TRUSTED_PROXY_HOPS` so that rate limits and the "last used from" address see the client's address, not the proxy's (see [configuration](configuration.md)).
