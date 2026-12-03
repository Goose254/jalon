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

/** Conditions Prisma d'un filtre de liste pour l'appelant `userId` : toutes doivent tenir. */
export const filterWhere = (
  filter: IssueFilter,
  custom: readonly CustomFilter[],
  userId: string,
): Prisma.IssueWhereInput[] => {
  const where: Prisma.IssueWhereInput[] = []
  if (filter.status !== undefined) {
    where.push({ statusId: { in: filter.status } })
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
  if (filter.q !== undefined) {
    where.push({ title: { contains: filter.q, mode: 'insensitive' } })
  }
  where.push(...subtaskWhere(filter))

  return [...where, ...customWhere(custom)]
}
