// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'
import type { IssuePriority } from '@jalon/shared'

/** Modèle de ticket d'un projet : les valeurs qu'il pré-remplit dans le formulaire de création, pour un type */
export type IssueTemplate = {
  id: string
  name: string
  /** Phrase courte du choix du modèle ; vide pour aucune */
  summary: string
  typeId: string
  /** Début du titre, espaces compris ; vide pour aucun */
  titlePrefix: string
  description: Document | null
  priority: IssuePriority | null
  labels: string[]
  /** Détermine si le modèle s'applique de lui-même à l'ouverture du formulaire ou au choix de son type */
  isDefault: boolean
  position: number
}

/** Corps de création ou de modification complète d'un modèle */
export type TemplateInput = {
  name: string
  summary: string
  typeId: string
  titlePrefix: string
  description: Document | null
  priority: IssuePriority | null
  labels: string[]
  isDefault: boolean
}

/** Variables de la modification d'un modèle */
export type UpdateTemplateInput = {
  id: string
  change: Partial<TemplateInput>
}

/** Variables du choix du modèle par défaut de son type */
export type TemplateDefaultInput = {
  id: string
  isDefault: boolean
}
