// -- Imports bibliothèques --
import { parseTicketReference } from '@jalon/shared'

// -- Imports internes --
import type { IssueFilter } from './issue-filter.js'
import type { Prisma } from '../database/generated/client.js'
import type { CustomFilter } from '../fields/field-filter.js'
import { customWhere } from '../fields/field-filter.repo.js'

const startOfDay = (date: string): Date => new Date(`${date}T00:00:00.000Z`)

const replaceMe = (values: readonly string[], userId: string): string[] =>
  values.map((value) => (value === 'me' ? userId : value))

/** Les identifiants de la colonne, ou son absence quand la liste contient `none`. */
const orNone = (
  column: 'sprintId' | 'fixVersionId',
  values: readonly string[],
): Prisma.IssueWhereInput => {
  const ids = values.filter((value) => value !== 'none')

  return {
    OR: [
      ...(ids.length > 0 ? [{ [column]: { in: ids } }] : []),
      ...(values.includes('none') ? [{ [column]: null }] : []),
    ],
  }
}

/**
 * Les sous-tâches sont masquées, sauf quand le filtre les demande, désigne un parent ou choisit des types : une
 * sous-tâche sans parent (importée telle quelle) reste visible.
 */
const subtaskWhere = (filter: IssueFilter): Prisma.IssueWhereInput[] => {
  const where: Prisma.IssueWhereInput[] = []
  const shown =
    filter.subtasks === true ||
    filter.type !== undefined ||
    (filter.parent !== undefined && filter.parent !== 'none')
  if (!shown) {
    where.push({ OR: [{ type: { isSubtask: false } }, { parentId: null }] })
  }
  if (filter.hasSubtasks !== undefined) {
    const some = { type: { isSubtask: true } }
    where.push({ children: filter.hasSubtasks ? { some } : { none: some } })
  }

  return where
}

/**
 * Les tickets d'un groupe du backlog (`all` : de tous les groupes) : ni epic, ni sous-tâche d'un parent, ni terminé, dans
 * le sprint ou hors des sprints ouverts.
 */
const backlogWhere = (group: string): Prisma.IssueWhereInput[] => [
  { type: { isEpic: false }, status: { category: { not: 'done' } } },
  { OR: [{ type: { isSubtask: false } }, { parentId: null }] },
  ...(group === 'all'
    ? []
    : [
        group === 'backlog'
          ? { OR: [{ sprintId: null }, { sprint: { state: 'closed' as const } }] }
          : { sprintId: group, sprint: { state: { not: 'closed' as const } } },
      ]),
]

/** Les tickets terminés avant `cutoff` hors du sprint actif : leur dernier changement de statut (ou leur création) est plus ancien. */
const doneBeforeWhere = (cutoff: Date): Prisma.IssueWhereInput[] => [
  { status: { category: 'done' }, createdAt: { lt: cutoff } },
  { OR: [{ sprintId: null }, { sprint: { state: { not: 'active' } } }] },
  { changes: { none: { field: 'status', createdAt: { gte: cutoff } } } },
]

/**
 * Le texte cherché : le titre le contient, ou la saisie désigne le ticket par son numéro (`104`, `#104`, `BSN-104`),
 * sous sa clé actuelle ou sous celle qu'il portait avant un déplacement.
 */
export const textWhere = (q: string): Prisma.IssueWhereInput => {
  const title: Prisma.IssueWhereInput = { title: { contains: q, mode: 'insensitive' } }
  const reference = parseTicketReference(q)
  if (reference === null) {
    return title
  }
  const project = reference.projectKey === null ? {} : { project: { key: reference.projectKey } }
  const oldProject =
    reference.projectKey === null ? {} : { oldProject: { key: reference.projectKey } }

  return {
    OR: [
      title,
      { number: reference.number, ...project },
      { redirects: { some: { oldNumber: reference.number, ...oldProject } } },
    ],
  }
}

/** Conditions Prisma d'un filtre de liste pour l'appelant `userId` : toutes doivent tenir. */
export const filterWhere = (
  filter: IssueFilter,
  custom: readonly CustomFilter[],
  userId: string,
): Prisma.IssueWhereInput[] => {
  const where: Prisma.IssueWhereInput[] = []
  if (filter.status !== undefined || filter.statusName !== undefined) {
    where.push({
      OR: [
        ...(filter.status === undefined ? [] : [{ statusId: { in: filter.status } }]),
        ...(filter.statusName ?? []).map((name) => ({
          status: { name: { equals: name, mode: 'insensitive' as const } },
        })),
      ],
    })
  }
  if (filter.type !== undefined) {
    where.push({ typeId: { in: filter.type } })
  }
  if (filter.priority !== undefined) {
    where.push({ priority: { in: filter.priority } })
  }
  if (filter.assignee !== undefined) {
    const ids = replaceMe(filter.assignee, userId).filter((value) => value !== 'none')
    where.push({
      OR: [
        ...(ids.length > 0 ? [{ assigneeId: { in: ids } }] : []),
        ...(filter.assignee.includes('none') ? [{ assigneeId: null }] : []),
      ],
    })
  }
  if (filter.reporter !== undefined) {
    where.push({ reporterId: { in: replaceMe(filter.reporter, userId) } })
  }
  for (const name of filter.label ?? []) {
    where.push({ labels: { some: { label: { nameKey: name.toLowerCase() } } } })
  }
  if (filter.parent !== undefined) {
    where.push({ parentId: filter.parent === 'none' ? null : filter.parent })
  }
  if (filter.category !== undefined) {
    where.push({ status: { category: { in: filter.category } } })
  }
  if (filter.dueBefore !== undefined) {
    where.push({ dueDate: { lte: startOfDay(filter.dueBefore) } })
  }
  if (filter.dueAfter !== undefined) {
    where.push({ dueDate: { gte: startOfDay(filter.dueAfter) } })
  }
  if (filter.updatedAfter !== undefined) {
    where.push({ updatedAt: { gt: new Date(filter.updatedAfter) } })
  }
  if (filter.updatedBefore !== undefined) {
    where.push({ updatedAt: { lt: new Date(filter.updatedBefore) } })
  }
  if (filter.watching === true) {
    where.push({ watchers: { some: { userId } } })
  }
  if (filter.sprint !== undefined) {
    where.push(orNone('sprintId', filter.sprint))
  }
  if (filter.version !== undefined) {
    where.push(orNone('fixVersionId', filter.version))
  }
  if (filter.hasPoints !== undefined) {
    where.push({ points: filter.hasPoints ? { not: null } : null })
  }
  if (filter.backlog !== undefined) {
    where.push(...backlogWhere(filter.backlog))
  }
  if (filter.doneBefore !== undefined) {
    where.push(...doneBeforeWhere(startOfDay(filter.doneBefore)))
  }
  if (filter.q !== undefined) {
    where.push(textWhere(filter.q))
  }
  if (filter.archived === 'only') {
    where.push({ archivedAt: { not: null } })
  } else if (filter.archived !== 'all') {
    where.push({ archivedAt: null })
  }
  where.push(...subtaskWhere(filter))

  return [...where, ...customWhere(custom)]
}
