// -- Imports bibliothèques --
import type { ReactNode } from 'react'
import type { EpicColor } from '@jalon/shared'

// -- Imports internes --
import type { EditorSnapshot, IssueSuggestion } from '@/components/ui/organisms/types/editor.types'
import type { CustomInput } from '@/pages/projects/tickets/shared/shared.types'
import type { FieldDefinition, Workflow } from '@/types/issues/definitions.types'
import type { Issue, UserRef } from '@/types/issues/issues.types'
import type { Project } from '@/types/projects/projects.types'
import type { IssueTemplate } from '@/types/templates/templates.types'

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
  /** Choix du modèle, placé sous le type */
  templatePicker: ReactNode
  /** Change quand un modèle remplace la description : l'éditeur, qui ne lit son contenu qu'au montage, repart */
  descriptionKey: number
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
  template: TemplateChoice
}

/**
 * Trace du dernier modèle appliqué : ce qu'il a mis dans le formulaire (priorité, étiquettes) et ce que la personne
 * a modifié à la main depuis (titre, description). Sans modèle, la priorité de référence est la priorité par défaut.
 */
export type TemplateTrace = {
  templateId: string | null
  priority: string
  labels: string[]
  titleEdited: boolean
  descriptionEdited: boolean
}

/** Résultat de l'application d'un modèle au formulaire */
export type TemplateApplication = {
  patch: Partial<TicketForm>
  trace: TemplateTrace
  /** Vrai quand la description vient du modèle : l'éditeur doit repartir de ce contenu */
  descriptionReplaced: boolean
}

/** Ce que le formulaire de création sait des modèles du projet */
export type TemplateChoice = {
  /** Modèles du type choisi, dans l'ordre ; vide quand il n'y en a pas ou que la liste n'a pas pu être lue */
  templates: IssueTemplate[]
  templateId: string | null
  /** Change quand un modèle remplace la description */
  descriptionKey: number
  /** Choisit un modèle, ou aucun ; demande confirmation avant de remplacer un titre ou une description saisis */
  select: (templateId: string | null) => void
  /** Détermine si la confirmation de remplacement est ouverte */
  confirming: boolean
  /** Remplace le contenu saisi par celui du modèle choisi */
  replace: () => void
  /** Garde le titre et la description saisis ; le modèle s'applique au reste */
  keep: () => void
}

/** État interne du choix du modèle, que le hook du formulaire pilote */
export type TemplateChoiceState = TemplateChoice & {
  /** Note que le titre ou la description du patch ont été saisis à la main */
  markEdited: (patch: Partial<TicketForm>) => void
  /** Applique le modèle par défaut du nouveau type du formulaire, ou aucun */
  switchType: (form: TicketForm) => void
  reset: () => void
}

/** Paramètres du hook du choix du modèle */
export type TemplateChoiceOptions = {
  projectId: string
  /** La liste des modèles n'est lue que formulaire ouvert */
  opened: boolean
  form: TicketForm
  /** Écrit des valeurs venues d'un modèle, sans les compter comme saisies */
  apply: (patch: Partial<TicketForm>) => void
}

/** Propriétés du choix du modèle dans le formulaire de création */
export type TemplatePickerProps = {
  templates: readonly IssueTemplate[]
  templateId: string | null
  onSelect: (templateId: string | null) => void
}
