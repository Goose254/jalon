import { ME_ID } from '@tests/e2e/support/projectsData'
import type { MockIssue } from '@tests/e2e/support/ticketsData'

const PRIORITY_RANK: Record<string, number> = { lowest: 0, low: 1, medium: 2, high: 3, highest: 4 }

type Sorter = (issue: MockIssue) => number | string | null

const SORTERS: Record<string, Sorter> = {
  created: (issue) => issue.createdAt,
  updated: (issue) => issue.updatedAt,
  priority: (issue) => PRIORITY_RANK[issue.priority] ?? 0,
  dueDate: (issue) => issue.dueDate,
  number: (issue) => issue.number,
  rank: (issue) => issue.rank,
  points: (issue) => issue.points,
}

const compare = (a: number | string, b: number | string): number => (a < b ? -1 : a > b ? 1 : 0)

/**
 * Ce que le serveur fait d'une liste : filtres de l'adresse (listes répétées, `me`, `none`, dates, champs
 * personnalisés, avancement), tri et sens, page à curseur (le curseur est le rang du premier ticket suivant).
 */
export const listIssues = (
  all: MockIssue[],
  params: URLSearchParams,
  cross: boolean,
  defaultSort: string,
): { issues: MockIssue[]; nextCursor: string | null } => {
  const many = (name: string): string[] => params.getAll(name)
  const person = (value: string): string => (value === 'me' ? ME_ID : value)
  const text = (params.get('q') ?? '').toLowerCase()

  const matches = (issue: MockIssue): boolean => {
    const assignees = many('assignee')
    const reporters = many('reporter')
    const custom = [...params.entries()].filter(([name]) => name.startsWith('cf.'))
    const labels = many('label')

    return (
      (many('status').length === 0 || many('status').includes(issue.status.id)) &&
      (many('type').length === 0 || many('type').includes(issue.type.id)) &&
      (many('priority').length === 0 || many('priority').includes(issue.priority)) &&
      (many('category').length === 0 || many('category').includes(issue.status.category)) &&
      (assignees.length === 0 ||
        assignees.some((value) =>
          value === 'none' ? issue.assignee === null : issue.assignee?.id === person(value),
        )) &&
      (reporters.length === 0 || reporters.some((value) => issue.reporter?.id === person(value))) &&
      labels.every((label) => issue.labels.includes(label)) &&
      (!cross || many('project').length === 0 || many('project').includes(issue.projectId)) &&
      (params.get('parent') === null ||
        (params.get('parent') === 'none'
          ? issue.parent === null
          : issue.parent?.number === Number(params.get('parent')?.slice(-12)))) &&
      (params.get('dueBefore') === null ||
        (issue.dueDate !== null && issue.dueDate <= params.get('dueBefore')!)) &&
      (params.get('dueAfter') === null ||
        (issue.dueDate !== null && issue.dueDate >= params.get('dueAfter')!)) &&
      (many('version').length === 0 ||
        many('version').some((value) =>
          value === 'none' ? issue.fixVersion === null : issue.fixVersion?.id === value,
        )) &&
      (many('sprint').length === 0 ||
        many('sprint').some((value) =>
          value === 'none' ? issue.sprint === null : issue.sprint?.id === value,
        )) &&
      (params.get('hasPoints') === null ||
        (params.get('hasPoints') === 'true') === (issue.points !== null)) &&
      (params.get('watching') !== 'true' || issue.watching) &&
      // Un groupe du backlog : ni epic, ni terminé.
      (params.get('backlog') === null ||
        (issue.status.category !== 'done' && !issue.type.isEpic)) &&
      // Comme le serveur : les tickets archivés sont masqués sauf `archived=only` ou `archived=all`.
      (params.get('archived') === 'all' ||
        (params.get('archived') === 'only') === (issue.archivedAt != null)) &&
      issue.title.toLowerCase().includes(text) &&
      custom.every(([name, value]) => {
        const stored = issue.custom[name.slice(3)] as { id?: string } | string | undefined
        const shown = typeof stored === 'object' ? (stored.id ?? '') : String(stored ?? '')

        return shown.toLowerCase().includes(value.toLowerCase())
      })
    )
  }

  const sort = params.get('sort') ?? defaultSort
  const sign = (params.get('order') ?? 'desc') === 'asc' ? 1 : -1
  const key = SORTERS[sort]!
  const sorted = all.filter(matches).sort((a, b) => {
    const left = key(a)
    const right = key(b)
    // Une valeur absente (échéance) passe toujours après les autres.
    if (left === null || right === null) {
      return left === right ? 0 : left === null ? 1 : -1
    }

    return sign * compare(left, right) || b.number - a.number
  })
  const limit = Number(params.get('limit') ?? 50)
  const start = Number(params.get('cursor') ?? 0)
  const page = sorted.slice(start, start + limit)

  return { issues: page, nextCursor: sorted.length > start + limit ? String(start + limit) : null }
}
