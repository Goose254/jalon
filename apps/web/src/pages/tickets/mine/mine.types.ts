// -- Imports internes --
import type { IssueFiltersState } from '@/hooks/issues/types'
import type { Project } from '@/types/projects/projects.types'

/** Vues rapides de « Mes tickets » ; `none` n'est choisie par aucun onglet (un filtre enregistré qui n'en est aucune) */
export type MyView = 'assigned' | 'created' | 'following' | 'none'

/** Propriétés du contenu de « Mes tickets » : la barre, le tableau et le pied de liste */
export type MyTicketsListProps = {
  view: MyView
  filters: IssueFiltersState
  projects: readonly Project[]
}
