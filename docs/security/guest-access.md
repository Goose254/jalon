# Guest access

A guest is a named outside person (a client, a contractor) who reads, and on tickets may comment on, only the items the
team chose to share with them. Guests are a third kind of account, next to persons and service accounts, and the whole
feature is closed until an administrator opens it.

## Off by default, two switches

- **Instance switch.** Administration > "Invités" > "Activer l'accès invité" (setting `guests.enabled`, off by
  default). While it is off nobody can invite a guest or share anything, guest accounts cannot sign in, an open guest
  session is refused on its next request, and the guest settings show only a reminder.
- **Project or space switch.** Paramètres > "Invités" > "Autoriser les invités" on a project or a standalone space
  (off by default), held by the new permission `project.guests.manage`. Both switches must be on for a share to work.

Turning either switch off makes every share of that scope inert at once: shares are checked when they are read, not by
a batch, and nothing is lost; turning the switch on again brings them back.

## Who manages guests

Guest accounts belong to the instance, not to a project. Creating a guest account and attaching a guest to a project or
standalone space are instance actions, on Administration > "Invités", under `instance.users.manage`: invite a guest by
name and address (optionally with a first project or space), attach them to more projects or spaces, detach them
(which revokes their shares there at once), deactivate, reactivate and delete. The instance switch needs
`instance.settings.manage`.

The permission `project.guests.manage` (scopes `project` and `space`) works only with guests already attached to that
project or space: turning the project or space switch on and off, sharing tickets and pages with those guests, revoking
shares, and making a team comment visible to guests. Its holders never create an account, never type an address and
never learn whether an address belongs to anyone. In Paramètres > "Invités" (shown only while the instance switch is on)
they see the guests attached to their project or space: display name, address, account state (invited, active,
deactivated) and the shares of that project or space, nothing about other projects or spaces and no sign-in dates. By
default only the system roles "Administrateur du projet" and "Administrateur de l'espace" hold it (they hold every key
valid in their scope); leads and members do not.

## The guard rule

A guest session is refused on every route of the API (403, reason `guest_only`) unless the route carries, in addition to
its normal marker, `@GuestAllowed('GST-nn')`. The rule is enforced by the global session guard for every HTTP request,
before and independently of permissions; the permission guard refuses a guest a second time on any permission-marked
route. At start-up the route audit refuses an unknown, duplicated or malformed `GST` identifier, and a test compares
the code with the [guest surface register](guest-surface.md): a route opened to guests without a line in the register,
or a line without its route, fails the build. A test of the persona matrix calls every route of the application as an
active guest with live shares and requires a refusal everywhere except on the registered `GST` routes.

The guest routes live under `/api/guest/...` and refuse a member's session (members use the ordinary routes). Each
reads through a dedicated repository whose every query joins a live share: the caller's own share, not revoked, not
expired, both switches on, the ticket or page not archived, not deleted, and for a page not under a view restriction.
An unknown, foreign, revoked or expired share answers 404. Every answer is built field by field from an allow-list.

Other entrances are closed to guests: the co-editing WebSocket (the session lookup only admits persons), the MCP server
and the OAuth authorization, consent and token routes for assistants (persons only), and `/api/v1` (service-account
tokens only). Sign-in through the identity provider is refused for an address held by a guest account, which is never
linked to an external identity.

## What a guest sees

- **Their account** (`GET /api/guest/me`): display name, email, language, the "recevoir les courriels" choice.
- **Their items** (`GET /api/guest/items`): kind, ticket key, title, project or space name, access level, last update.
- **A ticket**: key, title, description, type name, status name and category, priority, due date, created and updated
  dates, project name, and the assignee's display name. Nothing else: no reporter, no email, no identifier of another
  account, no avatar, no watchers, history, links, sub-tasks, parent or epic, sprint, version, labels, custom fields,
  time tracking or development panel.
- **Comments on a ticket**: comments are internal by default. A guest sees only their own comments on that ticket and
  team comments explicitly marked "Visible par les invités", with the author's display name and a team or guest flag.
  The comments of another guest of the same ticket are never shown to them; members see every comment, with an
  "Invité" or "Visible par les invités" badge. A guest with the `comment` level adds plain text: no mentions,
  references, attachments or formatting, no control characters other than tabs and line breaks; at most 5,000
  characters and 30 comments an hour. A guest cannot edit or delete a comment once sent.
- **Editing resets visibility**: any edit of a team comment marked visible to guests makes it internal again in the same
  transaction, whoever edits it, with an audit entry (`guest.comment_visibility`, `cause: edited`) and a line in the
  ticket history; the guest receives no mail. The author sees "Le commentaire n'est plus visible par les invités : il a
  été modifié." and a holder of `project.guests.manage` marks it visible again if it should be.
- **A page**: title, the stored content (never through the co-editing connection), last update and space name. No
  tree, children, history, comments, restriction list or authors. Pages are shared read-only. The images the page
  shows are served by `GET /api/guest/pages/:shareId/files/:fileId`, which checks the share and that the file is an
  image the page itself embeds, with the same headers as ordinary attachments; ticket descriptions cannot embed files.
- **Rich text** (description, comments, page, and the comment text in mail): references become neutral labels on the
  server, in the guest's language, never a name or an identifier: a mention reads "un membre de l'équipe" ("a team
  member"), a ticket reference "un autre ticket" ("another ticket") unless it is the shared ticket itself (then its
  key), a page reference "page interne" ("internal page"). A link whose address is relative, protocol-relative or
  without a scheme, cannot be read, or whose host is the instance's (compared in lower case, without a trailing dot,
  whatever the port, scheme or user name before the host; the instance's only public origin is `APP_ORIGIN`) keeps only
  its visible text; external links stay.
- **Their own security**: sign-out, password, authenticator application and recovery codes, open sessions, language
  and the mail choice. Not: profile picture (initials only), email change, passkey management, notifications, search,
  directory, filters or anything else. A guest's address cannot be changed: the administrator deletes the guest and
  invites the new address.

## Never a member

A guest can never hold a role grant, be in a group, lead a project, appear in a page restriction, watch a ticket, be
assigned, be offered in a mention or people picker, own a service account, save a filter, or connect an assistant. The
services refuse it, the directory and people queries only list persons, and the database refuses it too: triggers on
grants, page restrictions, group members, watchers, saved filters, assistant connections, assignees and project leads
reject a guest account, and the kind of an account cannot change. A person cannot become a guest or the reverse: a guest
who joins the team receives a new invitation as a person, once the guest account is deleted (which frees the address) or with another address.

## Inviting and sharing

From Administration > "Invités", an instance administrator invites a guest by name and address. The server creates a
guest account and sends an invitation (password and a mandatory second factor, as for a person), or reuses an existing
guest. An address held by a person or by a deactivated guest is refused with "Cette adresse ne peut pas être invitée",
whatever the reason. Attaching an active guest to a project or space sends them a mail in their language naming it
(the invitation mail covers a new account). An invited guest who has not activated their account cannot be deactivated,
only deleted. At most 50 guests per project or space and 200 shares per guest.

On a ticket or page, "Partager avec un invité" lists the shares and shares with a guest attached to that project or space, with
an access level (tickets: read, or read and comment; pages: read) and an optional expiry within a year. Everyone who
reads the item sees "Visible par n invité(s)". The comment composer shows "Visible par les invités", off every time,
only on a shared ticket and for a manager; a team comment can be made visible or internal again later, which is audited and written in the ticket history. A view-restricted page cannot be shared.

## What ends a share

- **Revoking** it, or removing the guest from the project or space ("Retirer tous ses accès").
- **Expiry**, checked at read time; the first read after expiry is audited.
- **A view restriction** later placed on the page, or on a page above it, revokes its guest shares in the same
  transaction, audited.
- **Moving** the ticket to another project revokes its shares; **archiving** or **deleting** the ticket or page hides
  them (a guest never sees an archived or deleted item).
- **Either switch** turned off makes the shares inert.
- **Detaching** the guest from the project or space revokes all their shares there.
- **Deactivating** the guest closes their sessions at once and their shares stop working; **deleting** the account
  removes its shares and attachments, keeps its comments (shown as from a removed guest) and frees the address: it can
  then be invited again, as a guest or as a person.

## Sessions and limits

Guests sign in with their password and a second factor only, never through the identity provider. A sign-in through the
provider with a guest's address is treated exactly like one with a person's address that is not linked: nothing is
linked, no session opens, and it becomes an access request (or is refused when requests are off), so nothing seen from
the outside tells that a guest account exists; approving such a request is refused. A guest's address blocks person
invitations and access requests only as long as the guest account exists. A guest session lasts at most 8 hours and
ends after 30 minutes without activity. Guests have the same sign-in lockouts as everyone, plus a
limit of 120 requests a minute per guest account on their routes.

## Mail

A guest receives mail in their language only when an item is shared with them (a sign-in link, never a link that grants
access by itself), when a team comment becomes visible to them, and when a shared ticket changes status; they can turn
these off. Mail to guests holds the ticket key and title and the comment text they may read, nothing internal. A guest
comment notifies the ticket's watchers like any comment, and emits `issue.commented` for webhooks without the guest's
email.

## Audit

Guest invited, attached to and removed from a project or space, activated, deactivated, deleted; share created,
revoked, expired (first read); comment visibility changed or reset by an edit; switches changed; and guest sign-ins as
for anyone. Every text received by the API is refused with a 400 when it holds a NUL character, which PostgreSQL cannot
store.

## Switching it off

Turn off Administration > "Invités" > "Activer l'accès invité". Every guest session is refused from its next request,
no guest can sign in, nothing can be shared, and the shares stay stored for when the switch is turned on again. To
remove guests for good, delete their accounts from the same page.
