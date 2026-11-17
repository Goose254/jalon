import type { IssueFilter } from '../issues/issue-filter.js'

/** Un filtre enregistré tel que les routes le servent. */
export type SavedFilterView = {
  id: string
  name: string
  /** `null` pour un filtre sur tous les projets lisibles. */
  projectId: string | null
  query: IssueFilter
  shared: boolean
  owner: { id: string; displayName: string }
  /** Vrai quand le filtre est celui de l'appelant. */
  mine: boolean
  createdAt: Date
  updatedAt: Date
}

export type NewSavedFilter = {
  ownerId: string
  projectId: string | null
  name: string
  query: IssueFilter
  shared: boolean
}

export type SavedFilterChange = { name?: string; query?: IssueFilter; shared?: boolean }
