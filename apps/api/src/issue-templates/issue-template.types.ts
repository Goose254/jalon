// -- Imports bibliothèques --
import type { IssuePriority } from '@jalon/shared'

// -- Imports internes --
import type { JsonObject } from '../issues/issue.types.js'

export const TEMPLATE_NAME_MAX = 80
export const TEMPLATE_SUMMARY_MAX = 200
export const TEMPLATE_TITLE_PREFIX_MAX = 60
/** Modèles par projet. */
export const TEMPLATES_MAX = 50

/** Un modèle tel que l'API le sert : les valeurs qu'il pré-remplit dans le formulaire de création. */
export type IssueTemplateView = {
  id: string
  name: string
  /** Phrase courte du choix du modèle ; vide pour aucune. */
  summary: string
  typeId: string
  /** Début du titre, espaces compris ; vide pour aucun. */
  titlePrefix: string
  description: JsonObject | null
  priority: IssuePriority | null
  labels: string[]
  isDefault: boolean
  position: number
}
