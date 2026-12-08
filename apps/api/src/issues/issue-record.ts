// -- Imports bibliothèques --
import { formatIssueKey, isEpicColor } from '@jalon/shared'
import type { EpicColor, IssuePriority, IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { IssueView, JsonObject } from './issue.types.js'
import { resolveCustom } from '../fields/custom-values.js'
import type { CustomFieldView } from '../fields/fields.types.js'
import { USER_REF_SELECT, toUserRefOrNull } from '../identity/user-ref.js'
import type { UserRefRow } from '../identity/user-ref.js'

/** Sélection Prisma d'un ticket avec tout ce que `IssueView` résout : projet, type, statut, personnes, parent, étiquettes. */
export const ISSUE_SELECT = {
  id: true,
  projectId: true,
  number: true,
  priority: true,
  title: true,
  description: true,
  dueDate: true,
  startDate: true,
  rank: true,
  points: true,
  epicColor: true,
  custom: true,
  version: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  archivedBy: { select: USER_REF_SELECT },
  project: { select: { key: true } },
  type: {
    select: { id: true, name: true, icon: true, color: true, isEpic: true, isSubtask: true },
  },
  status: { select: { id: true, name: true, category: true } },
  reporter: { select: USER_REF_SELECT },
  assignee: { select: USER_REF_SELECT },
  parent: { select: { id: true, number: true, title: true, epicColor: true } },
  sprint: { select: { id: true, name: true, state: true } },
  fixVersion: { select: { id: true, name: true, state: true } },
  labels: { select: { label: { select: { name: true } } } },
  children: {
    where: { type: { isSubtask: true } },
    select: { status: { select: { category: true } } },
  },
  _count: {
    select: {
      children: true,
      comments: true,
      attachments: true,
      watchers: true,
      linksFrom: true,
      linksTo: true,
    },
  },
} as const

type IssueRow = {
  id: string
  projectId: string
  number: number
  priority: IssuePriority
  title: string
  description: unknown
  dueDate: Date | null
  startDate: Date | null
  rank: string
  /** Décimal de la base : `toNumber` le rend en nombre. */
  points: { toNumber: () => number } | null
  epicColor: string | null
  custom: unknown
  version: number
  archivedAt: Date | null
  createdAt: Date
  updatedAt: Date
  archivedBy: UserRefRow | null
  project: { key: string }
  type: IssueView['type']
  status: { id: string; name: string; category: IssueStatusCategory }
  reporter: UserRefRow | null
  assignee: UserRefRow | null
  parent: { id: string; number: number; title: string; epicColor: string | null } | null
  sprint: IssueView['sprint']
  fixVersion: IssueView['fixVersion']
  labels: { label: { name: string } }[]
  /** Les sous-tâches du ticket : leur catégorie de statut suffit à compter celles qui sont terminées. */
  children: { status: { category: IssueStatusCategory } }[]
  _count: {
    children: number
    comments: number
    attachments: number
    watchers: number
    linksFrom: number
    linksTo: number
  }
}

/** Une couleur d'epic lue en base : un nom hors de la palette (retiré depuis) vaut aucune couleur. */
export const toEpicColor = (value: string | null): EpicColor | null =>
  isEpicColor(value) ? value : null

/** Date seule au format `AAAA-MM-JJ` (la colonne est une date, sans fuseau). */
export const dateOnly = (value: Date): string => value.toISOString().slice(0, 10)

/**
 * Ligne de la base vers le ticket servi ; les étiquettes sont triées sans tenir compte de la casse, et `custom` ne
 * garde que les champs actifs du type du ticket, résolus contre les définitions `fields` du projet.
 */
export const toIssueView = (row: IssueRow, fields: readonly CustomFieldView[]): IssueView => ({
  id: row.id,
  key: formatIssueKey(row.project.key, row.number),
  number: row.number,
  projectId: row.projectId,
  type: row.type,
  status: row.status,
  priority: row.priority,
  title: row.title,
  description: (row.description as JsonObject | null) ?? null,
  reporter: toUserRefOrNull(row.reporter),
  assignee: toUserRefOrNull(row.assignee),
  parent:
    row.parent === null
      ? null
      : {
          id: row.parent.id,
          key: formatIssueKey(row.project.key, row.parent.number),
          number: row.parent.number,
          title: row.parent.title,
          epicColor: toEpicColor(row.parent.epicColor),
        },
  dueDate: row.dueDate === null ? null : dateOnly(row.dueDate),
  startDate: row.startDate === null ? null : dateOnly(row.startDate),
  rank: row.rank,
  points: row.points === null ? null : row.points.toNumber(),
  epicColor: toEpicColor(row.epicColor),
  sprint: row.sprint,
  fixVersion: row.fixVersion,
  labels: row.labels
    .map((entry) => entry.label.name)
    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())),
  custom: resolveCustom(row.custom, row.type.id, fields) as JsonObject,
  version: row.version,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  childCount: row._count.children,
  subtaskCount: row.children.length,
  subtaskDone: row.children.filter((child) => child.status.category === 'done').length,
  commentCount: row._count.comments,
  attachmentCount: row._count.attachments,
  linkCount: row._count.linksFrom + row._count.linksTo,
  watcherCount: row._count.watchers,
  // Le ticket ne connaît pas l'appelant : le service qui le sert pose `watching`.
  watching: false,
  archivedAt: row.archivedAt,
  archivedBy: toUserRefOrNull(row.archivedBy),
})
