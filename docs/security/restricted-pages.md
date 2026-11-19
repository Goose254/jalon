# Restricted pages and orphaned restrictions

A page can carry a view restriction: only the listed accounts and groups, who must also hold `page.read` on the
space or project, can read it, and the restriction covers the page's whole subtree. A restriction never widens access, and an
instance administrator does not bypass it.

## What happens when the last reader goes away

Removing access must never be blocked by a page. When one of the following leaves a restricted page without any
active account that can still read it, the operation still succeeds and the page is flagged as orphaned:

- a space or project grant is removed or changed;
- a group membership is removed, or a group is deleted;
- an account is deactivated.

The flag is recomputed after every change of rights: it is lifted on its own as soon as a reader is back (a grant
restored, an account reactivated), and a page that stays orphaned keeps the date it was first flagged. A flagged page
stays hidden from everyone, instance administrators included.

## Listing and recovering orphaned pages

Instance administrators (`instance.projects.administer`) see the orphaned pages with two routes:

- `GET /api/admin/page-orphans` lists the flagged pages as `{ pageId, spaceId, spaceKey, since }`. The title and the
  content are never part of the answer.
- `POST /api/admin/page-orphans/:pageId/unrestrict` with `{ "reason": "..." }` (3 to 500 characters) lifts the page's
  own view restriction. The page then follows the rights of its space again. The action is recorded in the audit log as
  `page.unrestrict`, with the reason, the administrator and the page.

A page that is not flagged answers 404 to the second route, the same as an unknown page.

## Archiving a subtree

Archiving a page together with its sub-pages is refused with 409 `page_subtree_protected` when the subtree holds a live page or folder that the caller cannot read, or on which an edit restriction removes `page.delete` from them; nothing is archived, and the answer carries no count, id or title. Without `withChildren`, a page whose only live children are hidden from the caller gets the same answer instead of `page_has_children`, and an instance administrator off the lists has no bypass.

## Archived spaces

An archived space, and the knowledge base of an archived project, is read-only: every write on its pages, comments,
attachments, restrictions and members answers 409 with the reason `space_archived`, while reads keep working for those
who could read before. Restoring the space or the project lifts the rule.
