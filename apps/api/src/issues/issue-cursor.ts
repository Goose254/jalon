// -- Imports bibliothèques --
import { ISSUE_PRIORITIES } from '@jalon/shared'

// -- Imports internes --
import type { IssueSort, SortOrder } from './issue-filter.js'
import type { IssueView } from './issue.types.js'

/** Position dans une liste triée : la valeur du tri du dernier ticket servi, et son identifiant pour départager. */
export type IssueCursor = { value: string | number | null; id: string }

/** Valeur qu'un ticket porte pour ce tri. */
export const sortValue = (issue: IssueView, sort: IssueSort): IssueCursor['value'] => {
  switch (sort) {
    case 'number':
      return issue.number
    case 'created':
      return issue.createdAt.toISOString()
    case 'updated':
      return issue.updatedAt.toISOString()
    case 'priority':
      return issue.priority
    case 'dueDate':
      return issue.dueDate
    case 'rank':
      return issue.rank
    case 'points':
      return issue.points
  }
}

/** Curseur opaque lié au tri et au sens de la page qui l'a produit. */
export const encodeIssueCursor = (issue: IssueView, sort: IssueSort, order: SortOrder): string =>
  Buffer.from(
    JSON.stringify({ s: sort, o: order, v: sortValue(issue, sort), i: issue.id }),
  ).toString('base64url')

const validValue = (sort: IssueSort, value: unknown): value is IssueCursor['value'] => {
  switch (sort) {
    case 'number':
      return typeof value === 'number' && Number.isInteger(value) && value > 0
    case 'created':
    case 'updated':
      return typeof value === 'string' && !Number.isNaN(Date.parse(value))
    case 'priority':
      return ISSUE_PRIORITIES.some((priority) => priority === value)
    case 'dueDate':
      return value === null || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value))
    case 'rank':
      return typeof value === 'string' && value.length > 0 && value.length <= 200
    case 'points':
      return value === null || (typeof value === 'number' && Number.isFinite(value))
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** Lit un curseur de `encodeIssueCursor` ; `null` pour toute autre valeur, ou un curseur d'un autre tri. */
export const decodeIssueCursor = (
  value: string,
  sort: IssueSort,
  order: SortOrder,
): IssueCursor | null => {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
    if (typeof parsed !== 'object' || parsed === null) {
      return null
    }
    const { s, o, v, i } = parsed as Record<string, unknown>

    return s === sort &&
      o === order &&
      validValue(sort, v) &&
      typeof i === 'string' &&
      UUID_PATTERN.test(i)
      ? { value: v, id: i }
      : null
  } catch {
    return null
  }
}
