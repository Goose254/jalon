# Incoming email: what is trusted

Incoming email ([guide](../inbound-mail.md)) lets mail from outside create tickets and comments. This page states what
it opens, and what it relies on.

## What it opens

- **No new route and no listener.** Jalon fetches the mail: there is no public route (the
  [exposure register](exposure-register.md) and the [guest surface](guest-surface.md) are unchanged) and no SMTP
  server. The routes added are administration and project settings, behind `instance.settings.manage` and
  `project.mail.manage`.
- **One new outgoing connection**, to the IMAP server saved in the instance settings, listed in
  [outgoing calls](outbound.md). It is always encrypted (TLS from the start, or STARTTLS required), the certificate is
  always verified with no option to skip it, and TLS 1.2 is the minimum. The host is judged by the address policy and
  the connection goes to the address judged; the name only checks the certificate. The test action and the "last
  check" line report a class of result, never a server message.
- **Off by default**, for the instance and for each project.

## What it trusts

**The mail server's `Authentication-Results` header.** Jalon does not check SPF, DKIM or DMARC itself. It trusts the
result written by one server, named by its `authserv-id` in the settings, and reads only the topmost block of headers
carrying that exact identifier; anything below another header, or under another identifier, is ignored. Without a
configured identifier, nothing is accepted. This holds only if the server:

- checks DMARC on every incoming message and writes the result under its own identifier, at the top of the message;
- removes any `Authentication-Results` header carrying its own identifier that arrives from outside (RFC 8601,
  section 5).

If the server does not remove such headers and writes no DMARC result of its own, a forged header placed directly
under the real one would be read as part of the block. An operator who cannot guarantee both points must leave the
feature off. The admin section shows this requirement, and the [guide](../inbound-mail.md) says how to check it.

**Nothing is downloaded before that check.** Only the headers and the size announced by the server are read first.
A message is downloaded in full only once it is not automatic, its DMARC result passed, its sender is an eligible
account with the right on the target, and it is within the limits. Mail from an unauthenticated sender is never
downloaded or parsed beyond its headers.

**The `From:` address, read twice.** The address is read from the raw header by a strict rule (one `From:` header, one
address, ASCII letters, digits and the usual symbols only, no quotes, comments or encoded words) and by the MIME
parser; both must give the same address, or the message is refused.

**DMARC as proof of the `From:` address.** A `dmarc=pass` for the `From:` domain means that domain's owner sent or
signed the message. Jalon then matches the address to an account. A domain without a DMARC policy, or with a lax one
on its own servers, is as trustworthy as that domain's mail system; a person who can send mail as a colleague inside
the same domain can write as that colleague.

**The account's email address.** The `From:` address must be the email of an active person account. Guests, service
accounts, deactivated accounts and pending invitations are refused. The permission is checked when the message is
read, through the same rules as in the application.

## What it never does

- It never replies to an unknown or unauthenticated sender (no backscatter, no way to probe which addresses exist).
- It never stores a message, its subject or its body. The log keeps the time, the outcome and the reason; the sender's
  address only for accepted mail and known accounts, otherwise the domain.
- It never resolves mentions or references from mail, never lets HTML through, never fetches a remote resource, never
  unpacks, opens or renders an attachment, and handles no calendar invitations.
- It never processes its own outgoing mail: every mail Jalon sends carries an `X-Jalon-Loop` header, and a message
  carrying it is dropped. The value is a fixed tag of the instance (an HMAC of a constant label with a key derived from
  `APP_ENCRYPTION_KEY`); it is not verified on receipt, because the header's presence alone drops the message. Anyone
  can add the header, which only gets their own message dropped.

## Secrets

- The mailbox password is sealed like the SMTP password and takes part in encryption key rotation.
- Project address tags are random, stored as a SHA-256 hash for lookup and sealed for display (sealed place
  `project-mail.token`).
- Reply addresses are not stored: they are signed with a key derived from `APP_ENCRYPTION_KEY` (HKDF-SHA256, label
  `jalon:mail-in`) and carry the ticket, an expiry and a key version; the signature also covers the account they were
  made for. Changing the key invalidates them all.
