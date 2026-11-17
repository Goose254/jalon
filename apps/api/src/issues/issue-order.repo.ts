// -- Imports bibliothèques --
import { ISSUE_PRIORITIES } from '@jalon/shared'

// -- Imports internes --
import type { IssueCursor } from './issue-cursor.js'
import type { IssueSort, SortOrder } from './issue-filter.js'
import type { Prisma } from '../database/generated/client.js'

const COLUMNS = { number: 'number', created: 'createdAt', updated: 'updatedAt' } as const

/** Ordre d'une liste : le tri demandé, puis l'identifiant pour que deux tickets de même valeur gardent leur place. */
export const orderOf = (
  sort: IssueSort,
  order: SortOrder,
): Prisma.IssueOrderByWithRelationInput[] => {
  switch (sort) {
    case 'dueDate':
      // Les tickets sans échéance viennent en dernier dans les deux sens.
      return [{ dueDate: { sort: order, nulls: 'last' } }, { id: order }]
    case 'priority':
      return [{ priority: order }, { id: order }]
    case 'rank':
      return [{ rank: order }, { id: order }]
    case 'points':
      return [{ points: { sort: order, nulls: 'last' } }, { id: order }]
    default:
      return [{ [COLUMNS[sort]]: order }, { id: order }]
  }
}

/** Condition qui ne garde que les tickets situés après le curseur dans l'ordre de `orderOf`. */
export const afterCursor = (
  sort: IssueSort,
  order: SortOrder,
  cursor: IssueCursor,
): Prisma.IssueWhereInput => {
  const beyond = order === 'asc' ? 'gt' : 'lt'
  const tie = { id: { [beyond]: cursor.id } }
  switch (sort) {
    case 'priority': {
      const rank = ISSUE_PRIORITIES.indexOf(cursor.value as (typeof ISSUE_PRIORITIES)[number])
      const later =
        order === 'asc' ? ISSUE_PRIORITIES.slice(rank + 1) : ISSUE_PRIORITIES.slice(0, rank)

      return { OR: [{ priority: { in: [...later] } }, { priority: cursor.value as never, ...tie }] }
    }
    case 'dueDate': {
      if (cursor.value === null) {
        return { dueDate: null, ...tie }
      }
      const date = new Date(`${cursor.value as string}T00:00:00.000Z`)

      return { OR: [{ dueDate: { [beyond]: date } }, { dueDate: date, ...tie }, { dueDate: null }] }
    }
    case 'rank':
      return {
        OR: [
          { rank: { [beyond]: cursor.value as string } },
          { rank: cursor.value as string, ...tie },
        ],
      }
    case 'points': {
      if (cursor.value === null) {
        return { points: null, ...tie }
      }
      const points = cursor.value as number

      return { OR: [{ points: { [beyond]: points } }, { points, ...tie }, { points: null }] }
    }
    case 'number':
      return {
        OR: [
          { number: { [beyond]: cursor.value as number } },
          { number: cursor.value as number, ...tie },
        ],
      }
    default: {
      const column = COLUMNS[sort]
      const at = new Date(cursor.value as string)

      return { OR: [{ [column]: { [beyond]: at } }, { [column]: at, ...tie }] }
    }
  }
}
