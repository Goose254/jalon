// -- Imports internes --
import type { SpaceView } from '@/types/spaces/spaces.types'

/** Propriétés de la liste des espaces */
export type SpacesListProps = {
  /** Détermine si la personne peut créer un espace */
  canCreate: boolean
  onCreate: () => void
}

/** Propriétés du tableau des espaces */
export type SpacesTableProps = {
  spaces: readonly SpaceView[]
  /** Détermine si un filtre ou une recherche est actif, pour choisir le texte de l'état vide */
  filtered: boolean
  canCreate: boolean
  onCreate: () => void
  onOpen: (space: SpaceView) => void
}

/** Propriétés de la boîte de création d'un espace */
export type CreateSpaceDialogProps = {
  opened: boolean
  onClose: () => void
}

/** Champs en erreur du formulaire de création */
export type SpaceFieldErrors = {
  name?: string
  key?: string
}

/** État et actions du formulaire de création */
export type CreateSpaceForm = {
  name: string
  key: string
  description: string
  fieldErrors: SpaceFieldErrors
  problem: string | null
  pending: boolean
  setName: (value: string) => void
  setKey: (value: string) => void
  setDescription: (value: string) => void
  submit: () => void
  reset: () => void
}
