// -- Imports bibliothèques --
import type { ProjectMailView } from '@jalon/shared'

// -- Imports internes --
import type { ProjectMailMutations } from '@/hooks/projects/types'
import type { IssueType } from '@/types/workflow/workflow.types'

/** Propriétés du formulaire du courriel entrant d'un projet */
export type ProjectMailFormProps = {
  /** Réglages et adresse lus */
  view: ProjectMailView
  /** Types du projet, pour choisir celui des tickets créés */
  types: readonly IssueType[]
  /** Écriture et régénération */
  mutations: ProjectMailMutations
}
