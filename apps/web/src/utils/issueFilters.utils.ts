// -- Imports bibliothèques --
import { ISSUE_PRIORITIES, ISSUE_STATUS_CATEGORIES } from '@jalon/shared'

// -- Imports internes --
import type { ApiClientParams } from '@/types/api/client.types'
import type { IssueFilters, IssueSort, SortOrder } from '@/types/issues/issues.types'

/** Tris offerts, dans l'ordre où la liste les propose. */
export const ISSUE_SORTS: readonly IssueSort[] = [
  'created',
  'updated',
  'priority',
  'dueDate',
  'number',
  'rank',
  'points',
]

/** Préfixe des paramètres d'adresse qui portent un champ personnalisé. */
const CUSTOM_PREFIX: string = 'cf.'

const DATE_PATTERN: RegExp = /^\d{4}-\d{2}-\d{2}$/

/** Filtres qui admettent plusieurs valeurs : le paramètre se répète. */
const LIST_NAMES = [
  'status',
  'type',
  'assignee',
  'reporter',
  'label',
  'project',
  'sprint',
  'version',
] as const

/** Noms des paramètres d'adresse qui portent un filtre ou un tri, hors champs personnalisés. */
export const FILTER_PARAM_NAMES: readonly string[] = [
  ...LIST_NAMES,
  'priority',
  'category',
  'parent',
  'dueBefore',
  'dueAfter',
  'updatedBefore',
  'watching',
  'hasPoints',
  'subtasks',
  'hasSubtasks',
  'archived',
  'doneBefore',
  'q',
  'sort',
  'order',
]

const known = <Value extends string>(
  values: readonly string[],
  allowed: readonly Value[],
): Value[] =>
  values.filter((value: string): value is Value => (allowed as readonly string[]).includes(value))

/** Filtres écrits dans une adresse ; ce qui n'est pas une valeur connue est écarté plutôt que refusé par l'API. */
export const filtersFromSearch = (search: URLSearchParams): IssueFilters => {
  const all = (name: string): string[] =>
    search.getAll(name).filter((value: string): boolean => value !== '')
  const filters: IssueFilters = {}

  for (const name of LIST_NAMES) {
    const values: string[] = all(name)
    if (values.length > 0) {
      filters[name] = values
    }
  }
  const priority = known(all('priority'), ISSUE_PRIORITIES)
  if (priority.length > 0) {
    filters.priority = priority
  }
  const category = known(all('category'), ISSUE_STATUS_CATEGORIES)
  if (category.length > 0) {
    filters.category = category
  }
  const parent: string | undefined = all('parent')[0]
  if (parent !== undefined) {
    filters.parent = parent
  }
  for (const name of ['dueBefore', 'dueAfter', 'updatedBefore', 'doneBefore'] as const) {
    const date: string | undefined = all(name)[0]
    if (date !== undefined && DATE_PATTERN.test(date)) {
      filters[name] = date
    }
  }
  if (search.get('watching') === 'true') {
    filters.watching = true
  }
  const estimate: string | null = search.get('hasPoints')
  if (estimate === 'true' || estimate === 'false') {
    filters.hasPoints = estimate === 'true'
  }
  if (search.get('subtasks') === 'true') {
    filters.subtasks = true
  }
  const withSubtasks: string | null = search.get('hasSubtasks')
  if (withSubtasks === 'true' || withSubtasks === 'false') {
    filters.hasSubtasks = withSubtasks === 'true'
  }
  const archived: string | null = search.get('archived')
  if (archived === 'only' || archived === 'all') {
    filters.archived = archived
  }
  const text: string = (search.get('q') ?? '').trim()
  if (text !== '') {
    filters.q = text
  }
  const sort: IssueSort | undefined = known(all('sort'), ISSUE_SORTS)[0]
  if (sort !== undefined) {
    filters.sort = sort
  }
  const order: SortOrder | undefined = known(all('order'), ['asc', 'desc'] as const)[0]
  if (order !== undefined) {
    filters.order = order
  }
  const custom: Record<string, string> = {}
  search.forEach((value: string, name: string): void => {
    if (name.startsWith(CUSTOM_PREFIX) && name.length > CUSTOM_PREFIX.length && value !== '') {
      custom[name.slice(CUSTOM_PREFIX.length)] = value
    }
  })
  if (Object.keys(custom).length > 0) {
    filters.cf = custom
  }

  return filters
}

/** Retire d'une adresse tout ce qui est filtre ou tri, et y écrit ceux donnés ; le reste est gardé. */
export const writeFilters = (search: URLSearchParams, filters: IssueFilters): URLSearchParams => {
  const next: URLSearchParams = new URLSearchParams(search)
  for (const name of Array.from(next.keys())) {
    if (FILTER_PARAM_NAMES.includes(name) || name.startsWith(CUSTOM_PREFIX)) {
      next.delete(name)
    }
  }
  for (const [name, value] of Object.entries(requestParams(filters))) {
    for (const item of Array.isArray(value) ? value : [String(value)]) {
      next.append(name, item)
    }
  }

  return next
}

/** Paramètres de requête d'une liste : les listes répétées, les champs personnalisés en `cf.<clé>`. */
export const requestParams = (filters: IssueFilters): ApiClientParams => {
  const params: ApiClientParams = {}
  for (const [name, value] of Object.entries(filters)) {
    if (name === 'cf') {
      for (const [key, text] of Object.entries(filters.cf ?? {})) {
        params[`${CUSTOM_PREFIX}${key}`] = text
      }
    } else if (Array.isArray(value)) {
      params[name] = value as string[]
    } else if (value !== undefined) {
      params[name] = String(value)
    }
  }

  return params
}

const isEmpty = (value: unknown, name: string): boolean =>
  value === undefined ||
  value === '' ||
  // `hasPoints=false` (les tickets sans estimation) est un filtre, contrairement aux autres cases décochées.
  (value === false && name !== 'hasPoints' && name !== 'hasSubtasks') ||
  (Array.isArray(value) && value.length === 0) ||
  (typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === 0)

/** Filtres sans valeur vide : une liste vide, un texte vide ou un `false` ne filtrent rien. */
export const compactFilters = (filters: IssueFilters): IssueFilters =>
  Object.fromEntries(
    Object.entries(filters).filter(
      ([name, value]: [string, unknown]): boolean => !isEmpty(value, name),
    ),
  ) as IssueFilters

/** Filtres modifiés par un patch ; une valeur vide ou absente du patch retire le filtre. */
export const patchFilters = (filters: IssueFilters, patch: Partial<IssueFilters>): IssueFilters =>
  compactFilters({ ...filters, ...patch })

/** Vrai quand au moins un filtre est posé : le tri n'en est pas un. */
export const hasFilters = (filters: IssueFilters): boolean =>
  Object.keys(compactFilters(filters)).some(
    (name: string): boolean => name !== 'sort' && name !== 'order' && name !== 'subtasks',
  )

/** Filtres de départ sous ceux de l'adresse : une clé que l'adresse porte l'emporte sur le départ. */
export const withDefaults = (defaults: IssueFilters, filters: IssueFilters): IssueFilters => ({
  ...defaults,
  ...filters,
})
