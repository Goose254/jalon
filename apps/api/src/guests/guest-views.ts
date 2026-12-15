/*
 * Projections de l'accès invité. Chaque vue est une liste fermée de champs, construite champ par champ : aucun objet
 * interne n'y est étalé, pour qu'une colonne ajoutée plus tard à une lecture ne sorte jamais par mégarde.
 */

// -- Imports bibliothèques --
import { isLanguage } from '@jalon/shared'
import type {
  GuestAccountView,
  GuestCommentView,
  GuestDocument,
  GuestItemView,
  GuestMeView,
  GuestPageView,
  GuestScopeGuestView,
  GuestScopeShareView,
  GuestShareView,
  GuestTicketView,
  Language,
} from '@jalon/shared'

// -- Imports internes --
import type { GuestAccountRow, GuestSelfRow } from './guest-account.repo.js'
import type { GuestCommentRow } from './guest-comment-read.repo.js'
import { guestPageDocument, guestTicketDocument } from './guest-document.js'
import type { GuestRenderOptions } from './guest-document.js'
import type { GuestItemRow, GuestPageRow, GuestTicketRow } from './guest-read.repo.js'
import type { ScopeGuestRow, ShareRow } from './guest-scope.repo.js'

const emptyDocument = (): GuestDocument => ({ type: 'doc', content: [] })

export const toGuestMe = (row: GuestSelfRow, fallback: Language): GuestMeView => ({
  kind: 'guest',
  displayName: row.displayName,
  email: row.email,
  language: isLanguage(row.language) ? row.language : fallback,
  emails: row.guestMail,
})

export const toGuestItem = (row: GuestItemRow): GuestItemView => ({
  shareId: row.shareId,
  kind: row.ticket === null ? 'page' : 'ticket',
  key: row.ticket === null ? null : `${row.ticket.projectKey}-${row.ticket.number}`,
  title: row.ticket?.title ?? row.page?.title ?? '',
  scopeName: row.scopeName,
  level: row.level,
  updatedAt: (row.ticket?.updatedAt ?? row.page?.updatedAt ?? new Date(0)).toISOString(),
})

export const toGuestTicket = (
  row: GuestTicketRow,
  render: GuestRenderOptions,
): GuestTicketView => ({
  shareId: row.shareId,
  level: row.level,
  key: `${row.projectKey}-${row.number}`,
  title: row.title,
  description: guestTicketDocument(row.description, render),
  typeName: row.typeName,
  statusName: row.statusName,
  statusCategory: row.statusCategory,
  priority: row.priority,
  dueDate: row.dueDate === null ? null : row.dueDate.toISOString().slice(0, 10),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  projectName: row.projectName,
  assigneeName: row.assigneeName,
})

export const toGuestComment = (
  row: GuestCommentRow,
  guestId: string,
  render: GuestRenderOptions,
): GuestCommentView => ({
  id: row.id,
  authorName: row.authorName,
  from: row.byGuest ? 'guest' : 'team',
  own: row.authorId === guestId,
  body: guestTicketDocument(row.body, render) ?? emptyDocument(),
  createdAt: row.createdAt.toISOString(),
})

export const toGuestPage = (row: GuestPageRow, render: GuestRenderOptions): GuestPageView => ({
  shareId: row.shareId,
  title: row.title,
  content: guestPageDocument(row.content, render),
  updatedAt: row.updatedAt.toISOString(),
  spaceName: row.spaceName,
})

export const toShareView = (row: ShareRow): GuestShareView => ({
  id: row.id,
  guestId: row.guestId,
  guestName: row.guestName,
  level: row.level,
  expiresAt: row.expiresAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
  live: row.live,
})

export const toScopeShareView = (row: ShareRow): GuestScopeShareView => ({
  ...toShareView(row),
  target: {
    kind: row.target.kind,
    key: row.target.key,
    number: row.target.number,
    pageId: row.target.pageId,
  },
  title: row.title,
})

export const toScopeGuest = (row: ScopeGuestRow): GuestScopeGuestView => ({
  id: row.id,
  displayName: row.displayName,
  email: row.email,
  status: row.status,
  shares: row.shares.map(toScopeShareView),
})

export const toGuestAccount = (row: GuestAccountRow): GuestAccountView => ({
  id: row.id,
  displayName: row.displayName,
  email: row.email,
  status: row.status,
  createdAt: row.createdAt.toISOString(),
  lastSignInAt: row.lastSignInAt?.toISOString() ?? null,
  scopes: row.scopes,
  shares: row.shares.map((share) => ({ ...toScopeShareView(share), scopeName: share.scopeName })),
})
