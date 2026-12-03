# Account pages

Each signed-in person has an area under **Account** (`/compte`) with four sections. Everything in it is the person's own: no route of `/api/account` takes an account identifier, so a person can only ever read or change their own profile, preferences and sessions.

## Profile

- **Names.** First name and last name, and an optional display name. The display name shown everywhere (lists, comments, history, mentions, exports) is "first last" unless the person chose another one. It is stored on the account and recomputed when either name changes. Text is trimmed, bounded (80 characters for a name and a job title, 100 for a display name) and refuses control and bidirectional characters. Existing accounts keep their display name; the migration splits it into first and last name only when it is exactly two words, otherwise the whole name becomes the first name.
- **Job title.** Optional, shown in member lists and in the people picker.
- **Avatar.** Initials on a colour picked from a closed set of theme palette names (`info`, `accent`, `ok`, `warn`, `danger`, `neutral`). There is no image upload. Colours are shown on the person's own avatar and in the administration user list; other lists show the default colour.
- **Email address.** Changing it needs the current password. A confirmation link goes to the new address (single use, valid 60 minutes, stored hashed, never logged; the token travels in the URL fragment and is never sent to the web server) and a notice goes to the old one. The change takes effect only when the link is opened by the signed-in person; the other sessions and assistant connections are then closed and the change is audited. The answer to the request is the same whether or not the address belongs to another account, and the confirmation mail is simply never sent to an existing account's address. A second request within one minute sends nothing. Without a configured mail server, or for an account that signs in only through the identity provider, the change is not offered and an administrator changes the address.
- **Summary.** Read-only: the sign-in methods in use, member since, instance roles.

## Security

The one place for credentials: password (rules shown while typing; saving closes the other sessions and disconnects assistants), authenticator application, passkeys (add, rename, remove), recovery codes (with the count left), the single sign-on link, open sessions, and connected assistants. Every change of a credential asks for the current password.

## Notifications

For each event the person chooses whether it appears in the application, whether it is mailed, or both: assigned to me, mentioned in a ticket comment, comment on a ticket I watch, status change of a ticket I watch, mentioned in a page comment. The defaults are the behaviour from before preferences existed: in the application for everything, by mail for assignments and mentions only.

A preference only narrows. Who may receive an event is decided first, by the right to read the project or the page, and preferences are applied after; nobody is ever notified of their own action.

**Daily digest.** A person can receive one mail a day instead of immediate mails. It is sent by the maintenance job `notifications.send-digests` at 08:00 in the instance time zone, lists what happened since the previous one, and sends nothing when there is nothing. Visibility is checked again when it is sent: a ticket or page the person can no longer read is left out. Mails that carry the person's name or events end with a link to the notification preferences.

## Preferences

Time zone and date format (default: the instance's), used by the interface and by the person's mails; theme (light, dark, follow the system), stored on the account so it follows the person across browsers; start page after sign-in. The interface is French only: the language is shown as a fixed line.
