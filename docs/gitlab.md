# GitLab link

Jalon can follow the work done in GitLab and act on it. It works with gitlab.com and with any self-managed GitLab (any edition, including the free one), through the REST API v4 and project webhooks. It does not mirror GitLab issues: GitLab holds the code, Jalon holds the tickets.

> The API is complete and tested. The screens that drive it are still to come: until they land, the steps below describe what an administrator does through the API, and what ticket pages will show.

## What the link does

- **Development information on a ticket.** Branches, commits, merge requests, the latest pipeline status and releases that mention the ticket's key (for example `ABC-12` in a branch name, a commit message, a merge request title or description). Only the keys of the Jalon project that is linked count: a key from another project is ignored. Anyone who can read the ticket sees this information.
- **Automation rules.** "When a merge request is opened, merged or closed (optionally towards branches matching a pattern), move the ticket to status X."
- **Actions from a ticket.** Create a branch named after the ticket, create a merge request for a branch.
- **Versions.** Optionally, a GitLab release or tag marks the Jalon version of the same name as released, and releasing a version in Jalon creates the GitLab release.

## What Jalon sends to GitLab

Jalon only talks to the address of a connection you configured, with the access token of the bot you created, in the `PRIVATE-TOKEN` header. It sends:

| When                                     | Request                                                                                                                                         |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Connecting                               | `GET /user`, `GET /personal_access_tokens/self` (scopes and expiry, when your GitLab exposes it)                                                |
| Linking a project                        | `GET /projects/:id`, `POST /projects/:id/hooks` (a webhook for push, merge request, pipeline, tag and release events, with a secret of its own) |
| Unlinking                                | `DELETE /projects/:id/hooks/:hook_id`                                                                                                           |
| Checking a link, reconciling             | `GET /projects/:id`, `GET /projects/:id/hooks/:hook_id`, `GET /projects/:id/merge_requests`, `GET /projects/:id/repository/tags`                |
| Creating a branch or merge request       | `GET/POST /projects/:id/repository/branches`, `POST /projects/:id/merge_requests`                                                               |
| Releasing a version (optional, per link) | `GET /projects/:id/repository/tags/:name`, `POST /projects/:id/releases`                                                                        |

A merge request created from Jalon has a description that says it was requested through Jalon, by whom (the display name only, never an email address), and for which ticket. Redirects are never followed, and nothing is ever sent to another address.

## Create the bot token

Create a dedicated GitLab account or, simpler, a **project access token** on one project (or a group access token for several):

1. In GitLab, open the project, **Settings > Access tokens**, and add a token.
2. Role: **Maintainer** (needed to register a webhook on the project).
3. Scope: **`api`**. A token without it is refused when you connect.
4. Set an expiry date if your policy requires one. Jalon shows the expiry and the last four characters of the token, never the token itself. Replace the token before it expires (the connection can be updated with the new one).

A project access token only reaches its own project. To link several projects with one connection, use a token that can reach all of them (a group access token, or a bot user added to each project as Maintainer).

## Connect Jalon to your GitLab

Only an instance administrator (the `instance.integrations.manage` permission) manages connections. In the API: `POST /api/admin/integrations/gitlab/connections` with the name, the address of your GitLab and the token. Jalon calls GitLab to verify the token, stores it encrypted with `APP_ENCRYPTION_KEY`, and remembers the bot's user id (events caused by the bot never trigger automations).

- In production the address must be `https://`.
- Loopback, link-local and private network addresses are refused in production. A self-hosted GitLab on a private network is common: set `OUTBOUND_ALLOW_PRIVATE_NETWORKS=true` (formerly `GITLAB_ALLOW_PRIVATE_NETWORKS`, still read; see [`configuration.md`](configuration.md)). Outside production it is allowed by default.
- A GitLab installed under a sub-path (`https://example.com/gitlab`) works: give the address with the path.
- The address of a connection cannot change while projects are linked to it, and a connection with links cannot be deleted.

## Link a project

A project administrator (`project.settings.manage`) links a Jalon project to a GitLab project of a connection, by its numeric id or its path (`group/project`): `POST /api/projects/:projectId/gitlab/links`. Jalon registers the webhook on GitLab with a random secret kept encrypted; the webhook address is `APP_ORIGIN` followed by `/hooks/gitlab/<link id>`.

- If GitLab refuses to create the webhook, the link is not created and the answer carries the reason `hook_refused`.
- A link can be **disabled** without unlinking: its events are then refused and it is ignored by rules and actions.
- Unlinking removes the webhook. If GitLab cannot be reached, the link is removed anyway and the answer says the webhook is still there so you can delete it by hand.
- `GET .../links/:linkId/health` tells whether the webhook still exists, is enabled and still points at this Jalon.
- Two options per link, both off by default: mark a version released when a GitLab release or tag has its name (a leading `v` is ignored), and create the GitLab release when a version is released in Jalon (only when a tag of that name exists).

Your GitLab must be able to reach Jalon at `APP_ORIGIN`. On a self-managed GitLab, if Jalon is on a private network, an administrator may need to allow webhook requests to the local network (**Admin area > Settings > Network > Outbound requests**).

## Automation rules

Someone who can manage the project workflow (`project.workflow.manage`) defines rules per project and link: a trigger (merge request opened, merged or closed), an optional target branch pattern (`*` matches any run of characters, `?` one character, for example `release/*`) and the status to move the ticket to.

- A rule only moves a ticket when the workflow has a transition from its current status to the target. The roles allowed on that transition are ignored: the rule is the authorisation.
- A ticket in a status of the done category is not moved, unless the rule is set to also move from done.
- The history row has no author and names the GitLab merge request. Watchers get the usual "status changed" notification once.
- Events caused by the bot's own account never trigger rules. An event older than the state Jalon already has does not either.

## When events go wrong

GitLab sends events to Jalon, which stores them and answers at once; a worker inside the API processes them in order, per link. A failing event is retried with a growing delay (30 seconds, doubling, up to an hour) and abandoned after six attempts, or at once when its shape is not one Jalon understands. Abandoned ("dead") events are listed for project administrators with their kind, date and a short error code, never their content: `GET /api/projects/:projectId/gitlab/events/dead`, and replayed with `POST .../events/:eventId/replay`.

| Error code                                                         | Meaning and what to do                                                                                          |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `shape`                                                            | GitLab sent a payload Jalon does not understand (a newer or older GitLab). Replaying will fail again; report it |
| `gitlab_unreachable`, `gitlab_server_error`, `gitlab_rate_limited` | GitLab did not answer, or throttled Jalon. Replay once it is back                                               |
| `gitlab_unauthorized`, `gitlab_forbidden`                          | The bot's token expired or lost rights. Update the connection, then replay                                      |
| `internal`                                                         | An unexpected error in Jalon. Check the API log, then replay                                                    |

If nothing arrives, check the link health first. GitLab disables a webhook that fails several times in a row (the receiver must answer quickly and with a 2xx status); once the cause is fixed, re-enable it from GitLab's webhook settings by sending a test event.

**Reconciliation.** If events were lost (Jalon was down for a long time, a webhook was disabled), a project administrator can run `POST /api/projects/:projectId/gitlab/links/:linkId/reconcile`. Jalon re-reads the merge requests changed and the tags created since the last reconciliation (the last seven days on the first one) and applies them as if they had been delivered. Merged and closed merge requests apply their rules; a merge request that is only open is recorded but does not fire an "opened" rule, so a ticket that moved on since is not pulled back. The call is rate limited and is never run on a schedule.

## Security notes

- The webhook endpoint `/hooks/gitlab/<link id>` is public by nature. It answers the same `404` for an unknown link, a disabled link or a wrong secret; compares the secret in constant time; reads at most 1 MB; is rate limited per link; and stores the event without processing it. You may also restrict it to GitLab's addresses at your reverse proxy.
- The bot's token and the webhook secrets are encrypted at rest, never returned by any route and never written to logs or the audit log.
- Every change (connections, links, rules, replays) is in the audit log.
