// -- Imports bibliothèques --
import { ISSUE_STATUS_CATEGORIES } from '@jalon/shared'

// -- Imports internes --
import type { FilterScope } from '@/pages/projects/tickets/filters/filters.types'
import { reasonOf, statusOf } from '@/services/api/error.utils'
import type { SavedFilter } from '@/types/filters/filters.types'
import type { IssueFilters } from '@/types/issues/issues.types'
import { compactFilters } from '@/utils/issueFilters.utils'

/** Clés des textes de refus d'une action sur un filtre enregistré */
export type SavedFilterErrorKey = 'filter_limit' | 'forbidden' | 'notFound' | 'invalid' | 'generic'

/**
 * Requête à enregistrer pour les filtres affichés : sans valeur vide, sans le projet d'un filtre de projet ni
 * les champs personnalisés d'un filtre sur tous les projets, que l'API refuse.
 */
export const queryToSave = (filters: IssueFilters, projectId: string | null): IssueFilters => {
  const { project, cf, ...rest } = compactFilters(filters)

  return compactFilters({ ...rest, ...(projectId === null ? { project } : { cf }) })
}

/** Filtres enregistrés qui ont leur place dans la liste : ceux du projet, ou ceux sur tous les projets. */
export const savedFiltersOf = (
  filters: readonly SavedFilter[],
  projectId: string | null,
): SavedFilter[] => filters.filter((filter: SavedFilter): boolean => filter.projectId === projectId)

/** Une personne peut changer un filtre qu'elle possède, ou un filtre partagé quand elle gère le projet. */
export const canChange = (filter: SavedFilter, canShare: boolean): boolean =>
  filter.mine || (filter.shared && canShare)

/**
 * Filtres qui appliquent la requête d'un filtre enregistré à une liste. Sur tous les projets, un filtre sans
 * avancement les montre tous : l'adresse porte alors les trois, sinon la valeur de départ les écarterait.
 */
export const appliedQuery = (query: IssueFilters, projectId: string | null): IssueFilters =>
  projectId === null && query.category === undefined
    ? { ...query, category: [...ISSUE_STATUS_CATEGORIES] }
    : query

/** Filtres et paramètres d'adresse qui appliquent un filtre enregistré. */
export const applicationOf = (
  saved: SavedFilter,
  scope: FilterScope,
): { filters: IssueFilters; params: Record<string, string | null> } => {
  const filters: IssueFilters = appliedQuery(saved.query, scope.projectId)

  return { filters, params: scope.viewParams?.(filters) ?? {} }
}

/** Clé du texte d'un refus : motif nommé d'un 409, sinon le statut, sinon échec générique. */
export const savedFilterErrorKey = (error: Error): SavedFilterErrorKey => {
  if (reasonOf(error) === 'filter_limit') {
    return 'filter_limit'
  }
  const status: number | undefined = statusOf(error)
  if (status === 403) {
    return 'forbidden'
  }
  if (status === 404) {
    return 'notFound'
  }

  return status === 400 ? 'invalid' : 'generic'
}
