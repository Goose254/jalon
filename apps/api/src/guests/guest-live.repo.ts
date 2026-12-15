/*
 * Ce qu'est un partage vivant, en un seul endroit : non révoqué, non échu, d'un invité actif, sur un élément ni archivé
 * ni caché, dans une portée qui accepte des invités, et toujours dans la portée où il a été partagé. Les lectures de la
 * surface invitée et les comptes montrés aux membres passent tous par ces deux définitions : la condition de la base et
 * la vérification de la ligne lue.
 */

// -- Imports internes --
import type { Prisma } from '../database/generated/client.js'

/** Condition Prisma d'un partage vivant à l'instant donné ; à compléter par `stillInScope` sur la ligne lue. */
export const liveShareWhere = (now: Date): Prisma.GuestShareWhereInput => ({
  revokedAt: null,
  guest: { kind: 'guest', status: 'active' },
  AND: [
    { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    {
      OR: [
        {
          issueId: { not: null },
          issue: { archivedAt: null },
          project: { guestsEnabled: true, archivedAt: null },
        },
        {
          pageId: { not: null },
          page: { archivedAt: null, kind: 'page', viewRestrictors: { isEmpty: true } },
          space: {
            archivedAt: null,
            OR: [
              { projectId: null, guestsEnabled: true },
              { project: { guestsEnabled: true, archivedAt: null } },
            ],
          },
        },
      ],
    },
  ],
})

/** Sélection minimale pour `stillInScope`. */
export const SCOPE_CHECK_SELECT = {
  projectId: true,
  spaceId: true,
  issue: { select: { projectId: true } },
  page: { select: { spaceId: true } },
} as const

export type ScopeCheckRow = {
  projectId: string | null
  spaceId: string | null
  issue: { projectId: string } | null
  page: { spaceId: string } | null
}

/** Vrai quand l'élément est toujours dans la portée de son partage : un ticket ou une page déplacé ailleurs ne l'est plus. */
export const stillInScope = (row: ScopeCheckRow): boolean =>
  row.issue !== null
    ? row.issue.projectId === row.projectId
    : row.page !== null && row.page.spaceId === row.spaceId
