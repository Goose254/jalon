// -- Imports bibliothèques --
import type { ReactNode } from 'react'

/** Clé du texte d'un refus sur une définition (workflow ou champ) */
export type DefinitionErrorKey =
  | 'name_taken'
  | 'limit_reached'
  | 'last_status'
  | 'last_done_status'
  | 'status_in_use'
  | 'type_in_use'
  | 'epic_has_children'
  | 'field_in_use'
  | 'option_in_use'
  | 'template_limit'
  | 'automation_limit'
  | 'automation_invalid'
  | 'recurrence_limit'
  | 'recurrence_invalid'
  | 'project_archived'
  | 'forbidden'
  | 'tooMany'
  | 'notFound'
  | 'generic'

/** Propriétés du message d'un refus sur une définition */
export type DefinitionErrorProps = {
  error: Error
}

/** Boîte ouverte sur un élément : le dernier élément visé est gardé pendant la fermeture, pour rendre le focus */
export type DialogTarget<Item> = {
  /** Dernier élément visé ; nul tant qu'aucune boîte n'a été ouverte */
  item: Item | null
  /** Détermine si la boîte est ouverte */
  opened: boolean
  /** Ouvre la boîte sur un élément, ou sur aucun pour une création */
  open: (item?: Item) => void
  /** Ferme la boîte */
  close: () => void
}

/** Propriétés des boutons monter et descendre d'une ligne */
export type MoveButtonsProps = {
  /** Nom de la ligne, repris dans l'étiquette de chaque bouton */
  name: string
  /** Détermine si la ligne est la première */
  first: boolean
  /** Détermine si la ligne est la dernière */
  last: boolean
  onMove: (delta: -1 | 1) => void
}

/** Propriétés d'une section de page : carte, phrase d'explication et bouton d'ajout */
export type SettingsSectionProps = {
  title: string
  description: string
  /** Libellé du bouton d'ajout ; sans libellé, la section n'en propose pas */
  addLabel?: string
  onAdd?: () => void
  children: ReactNode
}
