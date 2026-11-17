// -- Imports internes --
import type { IssueFilters, UserRef } from '@/types/issues/issues.types'

/** Filtre enregistré, tel que l'API le sert */
export type SavedFilter = {
  id: string
  name: string
  /** Projet du filtre ; nul pour un filtre sur tous les projets */
  projectId: string | null
  query: IssueFilters
  /** Visible de toute personne qui lit le projet */
  shared: boolean
  owner: UserRef
  /** Vrai quand la personne connectée en est le propriétaire */
  mine: boolean
  createdAt: string
  updatedAt: string
}

/** Corps de création d'un filtre */
export type CreateFilterInput = {
  name: string
  projectId: string | null
  query: IssueFilters
  shared?: boolean
}

/** Changements d'un filtre : au moins un champ */
export type UpdateFilterInput = {
  name?: string
  query?: IssueFilters
  shared?: boolean
}
