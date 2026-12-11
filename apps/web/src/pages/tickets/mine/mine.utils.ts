// -- Imports bibliothèques --
import { ISSUE_STATUS_CATEGORIES } from '@jalon/shared'

// -- Imports internes --
import type { MyView } from '@/pages/tickets/mine/mine.types'
import type { IssueFilters } from '@/types/issues/issues.types'

/** Paramètre d'adresse qui porte la vue rapide. */
export const VIEW_PARAM: string = 'vue'

/** Paramètre d'adresse de l'affichage : la liste par défaut, ou `calendrier`. */
export const DISPLAY_PARAM: string = 'affichage'

/** Valeur de `affichage` qui montre le calendrier. */
export const CALENDAR_DISPLAY: string = 'calendrier'

/** Vues que les onglets proposent, dans l'ordre. */
export const MY_VIEWS: readonly Exclude<MyView, 'none'>[] = ['assigned', 'created', 'following']

/** Vue de l'adresse : « assignés à moi » par défaut ou sur une valeur inconnue. */
export const viewOf = (params: URLSearchParams): MyView => {
  const value: string | null = params.get(VIEW_PARAM)

  return value === 'created' || value === 'following' || value === 'none' ? value : 'assigned'
}

/** Filtre que chaque vue pose sous ceux de l'adresse. */
const PRESETS: Record<MyView, IssueFilters> = {
  assigned: { assignee: ['me'] },
  created: { reporter: ['me'] },
  following: { watching: true },
  none: {},
}

/** Avancement de départ : les tickets terminés ne s'affichent qu'à la demande. */
const OPEN_CATEGORIES: IssueFilters['category'] = ['todo', 'in_progress']

/** Valeurs de départ de la liste : le filtre de la vue, les tickets non terminés et les sous-tâches (celles qu'on m'a confiées en font partie). */
export const defaultsOf = (params: URLSearchParams): IssueFilters => ({
  ...PRESETS[viewOf(params)],
  category: OPEN_CATEGORIES,
  subtasks: true,
})

/** Vue qu'un filtre enregistré reproduit : l'onglet quand ses filtres sont exactement ceux de cette vue, sinon aucun. */
export const viewParamsOf = (filters: IssueFilters): Record<string, string | null> => {
  const only = (values: readonly string[] | undefined): boolean =>
    values?.length === 1 && values[0] === 'me'
  const view: MyView =
    filters.watching === true
      ? 'following'
      : only(filters.reporter) && filters.assignee === undefined
        ? 'created'
        : only(filters.assignee) && filters.reporter === undefined
          ? 'assigned'
          : 'none'

  return { [VIEW_PARAM]: view }
}

/** Tous les avancements : « Afficher aussi les tickets terminés ». */
export const ALL_CATEGORIES: IssueFilters['category'] = [...ISSUE_STATUS_CATEGORIES]
