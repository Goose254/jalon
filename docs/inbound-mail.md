# Incoming email

Jalon can read one mailbox and turn what people write into content:

- a message sent to a **project address** becomes a new ticket in that project;
- a **reply to a notification** about a ticket becomes a comment on that ticket.

It is off by default, for the instance and for each project. Nothing new listens for connections: Jalon fetches the
mail itself over IMAP, at an interval you choose. There is no inbound HTTP route and no SMTP listener.

Only people who could have done the same thing in the application can write in, from the address of their account,
and only when your own mail server has checked that the message really comes from that address (DMARC). Everything
else is dropped without a reply.

## Setting up the mailbox

1. Create a mailbox for Jalon on your mail server, for example `jalon@example.com`. Its local part (before the `@`)
   must be 14 characters or fewer and contain no `+`.
2. Make sure the server delivers **plus-addressed** mail (`jalon+anything@example.com`) to that mailbox. Most servers
   do this by default (Postfix `recipient_delimiter = +`, Exchange and Microsoft 365 "plus addressing", Gmail and
   Google Workspace, Fastmail, Dovecot with `recipient_delimiter`).
3. Make sure the server **checks DMARC** on incoming mail and writes the result in an `Authentication-Results` header,
   and that it **removes** any `Authentication-Results` header carrying its own identifier that arrives from outside
   (RFC 8601, section 5). See [the trusted server](#the-trusted-authentication-server) below.
4. In Administration > Paramètres de l'instance > "Courriel entrant" (permission `instance.settings.manage`), enter:

| Field                                   | Meaning                                                                                                           |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Relever la boîte                        | The switch. Off: nothing is read, and notifications carry no reply address                                        |
| Serveur IMAP, Port                      | The IMAP server. 993 for TLS from the start, 143 for STARTTLS                                                     |
| Chiffrement                             | TLS from the start, or STARTTLS (required). A plain connection is not possible                                    |
| Identifiant, Mot de passe               | The mailbox account. The password is stored encrypted and never shown again                                       |
| Dossier relevé                          | The folder that is read, `INBOX` by default                                                                       |
| Adresse de la boîte                     | The address people write to, without a tag (`jalon@example.com`)                                                  |
| Serveur d'authentification de confiance | The `authserv-id` your mail server writes in `Authentication-Results` (see below). Nothing is accepted without it |
| Intervalle de relève                    | 1 to 15 minutes, 5 by default                                                                                     |
| Après traitement                        | Mark read and move to a folder (`Jalon` by default, created when missing), or delete                              |

"Tester la connexion" connects, reads the status of the folder and disconnects. It reports only a class of result
(succeeded, unreachable, refused address, timeout, encryption failed, credentials refused, folder missing); it never
shows what the server said. "Dernière relève" shows the time and the result of the last check.

The certificate of the IMAP server is always verified. The connection goes through the same address policy as the
other outgoing calls ([outgoing calls](security/outbound.md)): a server on a private or internal network is refused in
production unless `OUTBOUND_ALLOW_PRIVATE_NETWORKS=true`.

### The trusted authentication server

Your mail server writes a header like this at the top of each incoming message:

```
Authentication-Results: mx.example.com;
  spf=pass smtp.mailfrom=example.org;
  dkim=pass header.d=example.org;
  dmarc=pass (p=reject) header.from=example.org
```

The first word, `mx.example.com` here, is its `authserv-id`. To find it, open a message that reached the mailbox from
outside, show its source ("Show original", "View source"), and read the topmost `Authentication-Results` header. Enter
that word, exactly, as the trusted authentication server.

Jalon reads only the **topmost** `Authentication-Results` headers carrying that exact identifier (the first one and
those directly below it). Any header further down, or written under another identifier, is ignored: a sender can put
any header in a message, but cannot put one above the headers your server adds on arrival. A message is accepted only
when that block contains a `dmarc=pass` result whose `header.from` is the domain of the message's `From:` address, and
no other DMARC result in the block disagrees. SPF or DKIM passing alone is not enough.

Microsoft 365 (`dmarc=pass action=none header.from=...`), Gmail, rspamd, OpenDMARC and Postfix with opendkim all
write forms Jalon reads. After a result, only dotted properties (`header.from`), `reason` and Microsoft 365's
`action` are accepted; any other word, a comment left with an unpaired `"` (a quoted address copied into a comment), or
two DMARC results in one header make the header unreadable, and the message is refused. Some Microsoft 365 tenants
write the header without any identifier (`Authentication-Results: spf=pass ...`); such a header cannot be told apart from one the sender wrote, so it is never
trusted and every message is refused (`auth_missing`). Fetch through a server that writes its own identifier instead.

If your server does not check DMARC, or does not write this header, incoming email cannot be used safely; leave it off.

**The server must remove incoming headers bearing its own identifier.** Jalon reads the block of headers carrying the
trusted identifier at the top of the message. If your server writes no DMARC result for a message, a header that the
sender placed in the message with the same identifier ends up directly under the real one, in the same block, and its
`dmarc=pass` would be read. RFC 8601 (section 5) requires the server to remove such headers on arrival; do not assume
yours does, check it. The admin section repeats this requirement.

How to check: from an outside account, send to the mailbox a message whose source already contains, at the top of its
headers, a line `Authentication-Results: <your identifier>; dmarc=pass header.from=<your sending domain>` (most clients
cannot add headers; use `swaks --add-header` or `sendmail` with a hand-written message). Open the message as received
and show its source. The test is passed when that line is gone, or when it was renamed (some servers rename it to
`X-Original-Authentication-Results`). If the line is still there, unchanged, under your server's own header, do not
turn incoming email on.

## Project addresses

Each project has its own address in Paramètres > "Courriel" (permission `project.mail.manage`, held by project
administrators), shown once the instance has a mailbox address:

```
jalon+k7m2q9x4w3r8t6y5p2n4b7v3c9@example.com
```

The tag is random: it cannot be guessed from the project key. "Régénérer l'adresse" draws a new one; the old address
stops working at once. The same screen holds:

- the switch "Créer des tickets par courriel", off by default;
- the type of the created tickets (the project's default type unless another is chosen; never an epic or a sub-task);
- "Appliquer le modèle par défaut du type": the type's default ticket template adds its title prefix, description,
  priority and labels, as when "Nouveau ticket" opens.

## Replies to notifications

When incoming email is on, each notification mail about a ticket carries a `Reply-To:` address like
`jalon+r.<token>@example.com`. The token names the ticket, expires after 30 days, and is signed with a key derived from
`APP_ENCRYPTION_KEY` that also covers the account the notification was sent to. A reply becomes a comment by that
person, as long as the reply comes from that same account. Changing `APP_ENCRYPTION_KEY` invalidates all reply
addresses.

The quoted original is removed from the reply, conservatively: lines starting with `>`, the "On ... wrote:" or "Le ...
a écrit :" line before them, a signature after `-- `, and Outlook's "Original Message" or "From: / Sent: / Subject:"
block. Answers written between quoted lines are kept. When in doubt, the text is kept.

## Who may write in

A message is accepted only when all of these hold:

1. **A person wrote it.** Not an automatic reply (`Auto-Submitted` other than `no`, `Precedence: auto_reply`, or any
   of `X-Auto-Response-Suppress`, `X-Autoreply`, `X-Autorespond`, `X-Autoresponder`, `X-Loop`, whatever its value), not
   bulk mail (`Precedence: bulk`, `list` or `junk`), not a mailing list (`List-Id`, `List-Unsubscribe`), not a delivery
   notice (empty return path), and not a mail Jalon sent itself (every outgoing mail carries an `X-Jalon-Loop` header;
   its presence alone drops the message). The subject is never a criterion.
2. **It targets one address.** Exactly one project or reply address among its recipients. The bare mailbox address is
   not a target.
3. **Its sender is authenticated.** Exactly one `From:` address, and a `dmarc=pass` for its domain from the trusted
   server (above).
4. **The sender has an account.** The `From:` address is the email of an active person account (letters compared
   without case, no tag removed, the display name ignored). Never a guest, a service account, a deactivated account or
   an invitation not yet accepted.
5. **The account has the right, at the time the message is read.** `issue.create` on the project for a new ticket;
   reading the project and `issue.comment` for a reply, and the account must be the one the reply address was made for.
6. **Within limits.** 20 messages per hour per account and 100 per hour per project; a message of more than 10 MB
   (size announced by the server, checked before download) is refused.

A message is also dropped when the same account already sent a message with the same `Message-ID` to this mailbox.
The fingerprint is recorded only after the sender was authenticated and recognised, and it includes the account, so
nobody can block a member's message by sending one with the same `Message-ID` first. A message without a `Message-ID`
is recognised, once downloaded and before anything is written, by a fingerprint of the account, its `From:` and `Date`
headers, a hash of its subject and a hash of its body: the same message relayed twice with different trace headers is
written once.

## What is dropped, and who is told

A dropped message is never answered when its sender is unknown or not authenticated: a reply would be backscatter, and
would tell a stranger which addresses exist. When an authenticated sender with an account is refused for a reason they
can act on (no permission, project address off or regenerated, reply address expired, ticket archived or deleted,
message too large, empty reply), they receive one short explanation in their language, at most one per hour.

After a new ticket is created, its author receives a confirmation with the ticket key and a link, and the list of
attachments that were not kept.

## Content

- **Title:** the subject, without `Re:`, `Fwd:`, `TR:` and similar prefixes, on one line and cut to the title length.
  An empty subject gives "(sans objet)" (or "(no subject)") in the sender's language.
- **Body:** the plain-text part when there is one, otherwise the HTML part turned into text. Scripts, styles and
  images are dropped; nothing is ever fetched; links keep only their text. The text becomes plain paragraphs, checked
  by the same rules as a description typed in the application. Mentions and ticket references are not resolved, and no
  HTML passes through. At most 20,000 characters.
- **Attachments:** kept only when the sender holds `issue.attach`, at most 10 per message, each through the ordinary
  attachment rules (size limit, type detection, cleaned file name). Images embedded in an HTML message are ignored.
  Nothing is opened, unpacked or rendered. An attachment that is refused does not stop the ticket.
- **Author and history:** the ticket or comment is written by the person, with the same history, notifications,
  webhooks and automation rules as in the application. The ticket history shows "Créé par courriel", the comment
  "Reçu par courriel".

## Running

The maintenance job `mail.inbound` runs every minute and checks the mailbox when the chosen interval has passed. One
check opens one connection. For each unread message it first downloads only the headers and the size announced by the
server, and applies every check that does not need the body: automatic mail, the trusted DMARC result, the sender's
account and rights, the target address, the duplicate and the rate limits. Only a message that passes is downloaded
in full: mail from an unauthenticated sender is never downloaded. One check reads the headers of at most 100 messages
and downloads at most 20, each message within 30 seconds, and takes no new message after 5 minutes (well within the
15-minute lock of the maintenance job). Up to 99 rejected messages ahead of a member's message are passed over in the
same check; a larger burst delays it by one check per 100 messages. A Valkey lock keeps two API processes from reading the mailbox together.

A message that fails for an unexpected reason at any step (it cannot be read, a database outage, a bug, the mailbox
refuses to move it) is left unread and retried at the next check, at most 3 times; it is then marked read and flagged
in the mailbox, and logged as failed. Attempts are counted per message of the mailbox (its UID), so a message the
server cannot deliver is set aside like any other. The other messages are handled in the same check. A message whose
handling exceeds its time is flagged at once rather than retried, so it is never written twice. The fingerprint is
marked pending before the ticket or comment is written and complete right after: if the process stops in between, the
message is found pending at the next check, flagged without being written again, and logged as failed ("writing
interrupted"). A malformed message is
dropped and logged; it never stops the check.

## Privacy and the log

The raw message is never stored: after it is handled, it is moved or deleted in the mailbox as configured.

"Courriels reçus", under the instance settings, lists the messages of the last 30 days: time, sender, project or
ticket, outcome and reason. The sender's address is kept only for an accepted message or a refused message from a known
account; for anyone else only the domain is kept. No subject and no content. To recognise a message seen before, Jalon
keeps a SHA-256 fingerprint of its `Message-ID` (or, without one, of the fields above), the account and the mailbox,
and counts failed attempts under a fingerprint of the message's place in the mailbox. The maintenance job
`mail.inbound-prune` deletes both after 30 days.

## Limits

| What                                  | Limit             |
| ------------------------------------- | ----------------- |
| Check interval                        | 1 to 15 minutes   |
| Headers read per check                | 100               |
| Time per check (no new message after) | 5 minutes         |
| Messages downloaded per check         | 20                |
| Time per message                      | 30 seconds        |
| Message size                          | 10 MB             |
| Body text                             | 20,000 characters |
| Attachments per message               | 10                |
| Messages per account                  | 20 per hour       |
| Messages per project                  | 100 per hour      |
| Explanations to one account           | 1 per hour        |
| Attempts after an unexpected failure  | 3                 |
| Reply address validity                | 30 days           |
| Log and fingerprints                  | 30 days           |

Incoming email is not exposed by the public API or the MCP server.
