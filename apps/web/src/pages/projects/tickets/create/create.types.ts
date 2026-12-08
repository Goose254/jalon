// -- Imports bibliothèques --
import type { EpicColor } from '@jalon/shared'

// -- Imports internes --
import type { EditorSnapshot, IssueSuggestion } from '@/components/ui/organisms/types/editor.types'
import type { CustomInput } from '@/pages/projects/tickets/shared/shared.types'
import type { FieldDefinition, Workflow } from '@/types/issues/definitions.types'
import type { Issue, UserRef } from '@/types/issues/issues.types'
import type { Project } from '@/types/projects/projects.types'

/** Valeurs du formulaire de création */
export type TicketForm = {
  typeId: string
  title: string
  description: EditorSnapshot
  priority: string
  assigneeId: string
  parentId: string
  dueDate: string
  /** Points tels que saisis ; vide pour « non estimé » */
  points: string
  fixVersionId: string
  sprintId: string
  /** Couleur de la pastille, quand le type choisi est un epic */
  epicColor: EpicColor | null
  labels: string[]
  custom: Record<string, CustomInput>
}

/** Erreurs affichées sous les champs : `title`, `description` ou la clé d'un champ personnalisé */
export type TicketFormErrors = Record<string, string>

/** Propriétés du formulaire de création */
export type TicketFormFieldsProps = {
  project: Project
  form: TicketForm
  errors: TicketFormErrors
  workflow: Workflow
  fields: readonly FieldDefinition[]
  people: readonly UserRef[]
  epics: readonly Issue[]
  searchIssues: (query: string) => Promise<IssueSuggestion[]>
  onChange: (patch: Partial<TicketForm>) => void
  /** Envoie le formulaire : Entrée dans le titre, Ctrl+Entrée dans la description */
  onSubmit: () => void
}

/** Ce que renvoie le hook du formulaire de création */
export type CreateTicketFormState = {
  form: TicketForm
  errors: TicketFormErrors
  /** Erreur du serveur qui ne se range pas sous un champ */
  failure: Error | null
  pending: boolean
  epics: Issue[]
  change: (patch: Partial<TicketForm>) => void
  submit: () => void
  reset: () => void
}
