# GitLab link

Jalon can follow the work done in GitLab and act on it. It works with gitlab.com and with any self-managed GitLab (any edition, including the free one), through the REST API v4 and project webhooks. It does not mirror GitLab issues: GitLab holds the code, Jalon holds the tickets.

## What the link does

- **Development information on a ticket.** Branches, commits, merge requests, the latest pipeline status and releases that mention the ticket's key (for example `ABC-12` in a branch name, a commit message, a merge request title or description). Only the keys of the Jalon project that is linked count: a key from another project is ignored. Anyone who can read the ticket sees this information.
- **Automation rules.** "When a merge request is opened, merged or closed (optionally towards branches matching a pattern), move the ticket to status X."
- **Actions from a ticket.** Create a branch named after the ticket, create a merge request for a branch.
- **Versions.** Optionally, a GitLab release or tag marks the Jalon version of the same name as released, and releasing a version in Jalon creates the GitLab release.

## What Jalon sends to GitLab

Jalon only talks to the address of a connection you configured, with the access token of the bot you created, in the `PRIVATE-TOKEN` header. It sends:

| When                                     | Request                                                                                                                                                                                                                    |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connecting                               | `GET /user`, `GET /personal_access_tokens/self` (scopes and expiry, when your GitLab exposes it)                                                                                                                           |
| Linking a project                        | `GET /projects/:id`, `POST /projects/:id/hooks` (a webhook for push, merge request, pipeline, tag and release events, with a secret of its own; not for a link without a webhook)                                          |
| Unlinking                                | `DELETE /projects/:id/hooks/:hook_id`                                                                                                                                                                                      |
| Checking a link, reconciling             | `GET /projects/:id`, `GET /projects/:id/hooks/:hook_id`, `GET /projects/:id/merge_requests`, `GET /projects/:id/merge_requests/:iid/commits`, `GET /projects/:id/repository/tags`, `GET /projects/:id/repository/branches` |
| Creating a branch or merge request       | `GET/POST /projects/:id/repository/branches`, `POST /projects/:id/merge_requests`                                                                                                                                          |
| Releasing a version (optional, per link) | `GET /projects/:id/repository/tags/:name`, `POST /projects/:id/releases`                                                                                                                                                   |

A merge request created from Jalon has a description that says it was requested through Jalon, by whom (the display name only, never an email address), and for which ticket. Redirects are never followed, and nothing is ever sent to another address.

## Create the bot token

Create a dedicated GitLab account or, simpler, a **project access token** on one project (or a group access token for several):

1. In GitLab, open the project, **Settings > Access tokens**, and add a token.
2. Role: **Maintainer** (GitLab lets Maintainers, Owners and instance administrators manage a project's webhooks; a lower role cannot register one).
3. Scope: **`api`**. A token without it is refused when you connect.
4. Set an expiry date if your policy requires one. Jalon shows the expiry and the last four characters of the token, never the token itself. Replace the token before it expires (the connection can be updated with the new one).

A project access token only reaches its own project. To link several projects with one connection, use a token that can reach all of them (a group access token, or a bot user added to each project as Maintainer). The token of a GitLab administrator also works, since administrators can manage every project's webhooks.

Prefer a dedicated account (a bot) to a person's token, so that what Jalon does on GitLab (branches, merge requests, releases) is not attributed to a person. A link made without a webhook (see below) does not need the right to manage webhooks.

## Connect Jalon to your GitLab

Only an instance administrator (the `instance.integrations.manage` permission) manages connections, in Administration > Intégrations, card "Connexions GitLab" ("Ajouter une connexion"), or through the API: `POST /api/admin/integrations/gitlab/connections` with the name, the address of your GitLab and the token. Jalon calls GitLab to verify the token, stores it encrypted with `APP_ENCRYPTION_KEY`, and remembers the bot's user id (events caused by the bot never trigger automations).

- In production the address must be `https://`.
- Loopback, link-local and private network addresses are refused in production. A self-hosted GitLab on a private network is common: set `OUTBOUND_ALLOW_PRIVATE_NETWORKS=true` (formerly `GITLAB_ALLOW_PRIVATE_NETWORKS`, still read; see [`configuration.md`](configuration.md)). Outside production it is allowed by default.
- A GitLab installed under a sub-path (`https://example.com/gitlab`) works: give the address with the path.
- The address of a connection cannot change while projects are linked to it, and a connection with links cannot be deleted.

## Link a project

A project administrator (`project.settings.manage`) links a Jalon project to a GitLab project of a connection, by its numeric id or its path (`group/project`): `POST /api/projects/:projectId/gitlab/links`, or in the project's **Paramètres > GitLab**, "Lier un dépôt". Two modes:

- **With a webhook** (default). Jalon registers the webhook on GitLab with a random secret kept encrypted; the webhook address is `APP_ORIGIN` followed by `/hooks/gitlab/<link id>`. GitLab calls Jalon on every push, merge request, pipeline, tag and release.
- **Without a webhook** (`"webhook": false`, "manual sync"). Nothing is registered on GitLab and the link has no secret. See [Link without a webhook](#link-without-a-webhook).

Other rules:

- A link can be **disabled** without unlinking: its events are then refused and it is ignored by rules and actions.
- Unlinking removes the webhook. If GitLab cannot be reached, the link is removed anyway and the answer says the webhook is still there so you can delete it by hand. A link without a webhook has nothing to remove.
- `GET .../links/:linkId/health` tells whether the webhook still exists, is enabled and still points at this Jalon, or answers `no_webhook` for a link without one (a state, not an error).
- Two options per link, both off by default: mark a version released when a GitLab release or tag has its name (a leading `v` is ignored), and create the GitLab release when a version is released in Jalon (only when a tag of that name exists).

If linking with a webhook is refused, the answer is a `409` with a `reason` that says why. Jalon never returns GitLab's own text, only a closed classification:

| Reason                   | Meaning                                                                                                                                                   | What to do                                                                                                                                                                                                           |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hook_forbidden`         | GitLab answered 401 or 403 when Jalon created the webhook: the token may not manage webhooks on that project.                                             | Give the token's account the Maintainer or Owner role on the project, or use the token of a GitLab administrator. Or link without a webhook.                                                                         |
| `hook_url_rejected`      | GitLab answered 422 or 400: it refused the webhook address. The answer carries `origin` (the address Jalon proposed, without path or secret) and `cause`. | `cause` is `local_address` (see below), `unresolved_host` (GitLab cannot resolve the name), `invalid_url` (check `APP_ORIGIN`) or `other` (no usable reason). Fix the address, or link without a webhook.            |
| `app_origin_unreachable` | `APP_ORIGIN` is a loopback or otherwise local address (`localhost`, `127.0.0.1`, `[::1]`, link-local). Jalon refuses before calling GitLab.               | Set `APP_ORIGIN` to an address GitLab can reach, or link without a webhook. A private network address (`10.x`, `192.168.x`, `172.16.x`) is not refused by Jalon: GitLab decides, and may answer `hook_url_rejected`. |

**GitLab refuses local addresses.** By default a GitLab instance refuses webhooks that point to localhost or to a private network. A GitLab administrator can allow them in **Admin area > Settings > Network > Outbound requests**, by ticking **Allow requests to the local network from webhooks and integrations**. This is the usual cause when Jalon runs on a private network next to a self-managed GitLab, and the reason Jalon on a developer's machine cannot register a webhook on a GitLab elsewhere: GitLab could never call it back. In both cases, linking without a webhook works.

GitLab's documentation lists the Maintainer and Owner roles as the ones that can configure webhooks, and says administrators have every permission. It also limits webhook creation to five requests per minute per user and project. Its documentation does not give the exact error body for a refused address: Jalon classifies the validation message GitLab returns on the `url` field, and anything it does not recognise becomes `other`.

## Link without a webhook

For a GitLab that cannot reach Jalon (Jalon on a laptop, behind a firewall, or on another network), link with `"webhook": false`. Jalon then registers nothing and keeps no secret, and the receiver answers its usual `404` for that link. Everything Jalon does itself keeps working:

- The **development panel** of a ticket is fed by **reconciliation** (`POST .../links/:linkId/reconcile`, the **Resynchroniser** button, shown prominently on such a link). It reads the merge requests changed since the last run (the last seven days on the first one), the tags created since, the branches whose name carries a key of the project (up to 300 of them) and the latest 20 commits of each open merge request among those it read (at most 20 merge requests). A commit is linked to a ticket when its message or its branch name cites the key.
- **Creating a branch** and **creating a merge request** from a ticket, and **outgoing release sync** (creating the GitLab release when a version is released).

What it cannot do: it sees nothing until someone resynchronises, and it never gets pipeline status, pushes as they happen or branch deletions.

**Automation rules and reconciled merge requests.** Rules run on events. A reconciled merge request that is **merged** or **closed** applies its rules, as a webhook event would (when GitLab does not say who merged or closed it, the author is taken as the actor). A merge request that is only **open** is recorded but never fires an "opened" rule, so a ticket that moved on since is not pulled back. The project's automation settings say so when none of its repositories has a webhook.

A link made without a webhook can be upgraded: **Activate the webhook** in the repository menu, or `POST .../links/:linkId/register-webhook`. It fails with the same reasons as above, plus `webhook_exists` if the link already has one. There is no way back except unlinking and linking again.

## Automation rules

Someone who can manage the project workflow (`project.workflow.manage`) defines rules per project and link: a trigger (merge request opened, merged or closed), an optional target branch pattern (`*` matches any run of characters, `?` one character, for example `release/*`) and the status to move the ticket to.

- A rule only moves a ticket when the workflow has a transition from its current status to the target. The roles allowed on that transition are ignored: the rule is the authorisation.
- A ticket in a status of the done category is not moved, unless the rule is set to also move from done.
- The history row has no author and names the GitLab merge request. Watchers get the usual "status changed" notification once.
- A rule is never stopped by a column limit. When the project's limits are blocking (see the board's column limits) and the target column is full, the ticket moves anyway, so that a merge is not lost. The history row then carries `wipLimitExceeded: true` (the ticket page says that the column limit was exceeded by an automation) and the column shows its over-limit state on the board like any other.
- A ticket that has been archived is read-only: a rule does not move it.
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

**Reconciliation.** If events were lost (Jalon was down for a long time, a webhook was disabled), a project administrator can run `POST /api/projects/:projectId/gitlab/links/:linkId/reconcile`. Jalon re-reads the merge requests changed and the tags created since the last reconciliation (the last seven days on the first one), the branches that cite a ticket and the recent commits of open merge requests, and applies them as if they had been delivered. Merged and closed merge requests apply their rules; a merge request that is only open is recorded but does not fire an "opened" rule, so a ticket that moved on since is not pulled back. The call answers `{mergeRequests, tags, branches, commits, since}`, is rate limited and is never run on a schedule.

## Security notes

- The webhook endpoint `/hooks/gitlab/<link id>` is public by nature. It answers the same `404` for an unknown link, a disabled link or a wrong secret; compares the secret in constant time; reads at most 1 MB; is rate limited per link; and stores the event without processing it. You may also restrict it to GitLab's addresses at your reverse proxy.
- The bot's token and the webhook secrets are encrypted at rest, never returned by any route and never written to logs or the audit log.
- Every change (connections, links, rules, replays) is in the audit log.
