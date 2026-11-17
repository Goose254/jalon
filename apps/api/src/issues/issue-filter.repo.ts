// -- Imports internes --
import type { IssueFilter } from './issue-filter.js'
import type { Prisma } from '../database/generated/client.js'
import type { CustomFilter } from '../fields/field-filter.js'
import { customWhere } from '../fields/field-filter.repo.js'

const startOfDay = (date: string): Date => new Date(`${date}T00:00:00.000Z`)

const replaceMe = (values: readonly string[], userId: string): string[] =>
  values.map((value) => (value === 'me' ? userId : value))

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
  if (filter.q !== undefined) {
    where.push({ title: { contains: filter.q, mode: 'insensitive' } })
  }

  return [...where, ...customWhere(custom)]
}
