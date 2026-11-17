// -- Imports internes --
import type { FilterScope } from '@/pages/projects/tickets/filters/filters.types'
import type { FieldDefinition, Workflow } from '@/types/issues/definitions.types'
import type { Issue, UserRef } from '@/types/issues/issues.types'
import type { Project } from '@/types/projects/projects.types'

/** Propriétés de la barre de filtres */
export type TicketsToolbarProps = {
  scope: FilterScope
  canCreate: boolean
  onCreate: () => void
}

/** Propriétés du tableau des tickets */
export type TicketsTableProps = {
  issues: readonly Issue[]
  /** Projets nommés dans une colonne « Projet » ; absents, la colonne n'existe pas (liste d'un seul projet) */
  projects?: readonly Project[]
  /** Légende du tableau, lue par les lecteurs d'écran ; absente, celle d'une liste de projet */
  caption?: string
  /** Textes de l'état vide quand aucun filtre n'est posé ; absents, ceux d'une liste de projet */
  empty?: { title: string; text: string }
  filtered: boolean
  /** Détermine si la personne peut créer un ticket : l'état vide le propose */
  canCreate?: boolean
  onCreate?: () => void
  onClear: () => void
}

/** Propriétés de la création d'un ticket */
export type CreateTicketDialogProps = {
  project: Project
  opened: boolean
  workflow: Workflow
  /** Champs personnalisés du projet ; nuls tant qu'ils ne sont pas chargés */
  fields: readonly FieldDefinition[] | null
  people: readonly UserRef[]
  onClose: () => void
}

/** Propriétés de la cellule du projet d'un ticket */
export type ProjectCellProps = {
  /** Projet du ticket ; nul quand il n'est pas dans la liste des projets lus */
  project: Project | null
}

/** Propriétés du pied de liste : le nombre de tickets affichés et « Charger plus » */
export type TicketsMoreProps = {
  /** Nombre de tickets affichés */
  count: number
  /** Détermine si une page suivante existe */
  hasNext: boolean
  /** Détermine si la page suivante se charge */
  loading: boolean
  onMore: () => void
}
