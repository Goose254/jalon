// -- Imports bibliothèques --
import type { ReactNode } from 'react'
import type { Document } from '@jalon/editor'

// -- Imports internes --
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import type { RelatedMutations } from '@/hooks/issues/types'
import type { IssueAccess } from '@/pages/projects/tickets/shared/shared.types'
import type { SubtasksRefusal } from '@/types/issues/actions.types'
import type { FieldDefinition, Workflow } from '@/types/issues/definitions.types'
import type { CustomValue, Issue, IssuePatch, UserRef } from '@/types/issues/issues.types'
import type { Attachment, Comment, IssueLink, UploadProgress } from '@/types/issues/related.types'
import type { Project } from '@/types/projects/projects.types'

/** Écriture sur le ticket : champs modifiés, mouvement ; vrai quand le serveur l'a acceptée */
export type IssueEditing = {
  /** Modifie des champs à partir de la version courante du ticket */
  patch: (patch: IssuePatch) => Promise<boolean>
  /** Applique une transition à partir de la version courante ; `confirmSubtasks` fait passer aussi les sous-tâches ouvertes */
  move: (transitionId: string, confirmSubtasks?: boolean) => Promise<boolean>
  /** Le passage au statut terminé refusé parce que des sous-tâches sont ouvertes, en attente de la confirmation de la personne */
  subtasksRefusal: PendingSubtasks | null
  dismissSubtasksRefusal: () => void
  /** Détermine si une écriture est en cours */
  saving: boolean
  /** Refus du serveur autre que `stale`, jusqu'à l'écriture suivante */
  error: Error | null
  /** Vrai quand le serveur a refusé une écriture parce que le ticket avait changé */
  stale: boolean
  dismissStale: () => void
  /** Texte annoncé aux lecteurs d'écran après une écriture réussie */
  announcement: string
  clearError: () => void
  /** Montre le refus d'une écriture faite ailleurs (le suivi du ticket) avec les autres */
  fail: (error: Error) => void
}

/** Un mouvement refusé tant que des sous-tâches sont ouvertes, et le motif du refus */
export type PendingSubtasks = {
  transitionId: string
  refusal: SubtasksRefusal
}

/** Ce que les sections du ticket partagent */
export type TicketContext = {
  project: Project
  issue: Issue
  access: IssueAccess
  editing: IssueEditing
  workflow: Workflow
  fields: readonly FieldDefinition[]
  people: readonly UserRef[]
}

/** Propriétés d'une section du ticket */
export type TicketSectionProps = {
  context: TicketContext
}

/** Propriétés du bandeau « ticket modifié entre-temps » */
export type StaleBannerProps = {
  onDismiss: () => void
}

/** Propriétés de l'édition du titre */
export type TitleEditorProps = {
  context: TicketContext
}

/** Propriétés de l'éditeur de description d'une section (description ou commentaire) */
export type DocumentEditorProps = {
  initial: Document | null
  members: readonly UserRef[]
  projectId: string
  label: string
  placeholder: string
  submitLabel: string
  pending: boolean
  error: Error | null
  onSubmit: (document: Document | null) => void
  onCancel?: () => void
  /** Détermine si un contenu vide peut être enregistré (la description, oui ; un commentaire, non) */
  allowEmpty: boolean
  autoFocus?: boolean
}

/** Propriétés d'un commentaire */
export type CommentItemProps = {
  comment: Comment
  context: TicketContext
  mutations: RelatedMutations
  /** Appelé avec le refus d'une suppression, pour l'afficher sous la liste */
  onRemoveError: (error: Error | null) => void
}

/** Propriétés du bouton qui montre un commentaire aux invités ou le rend interne */
export type CommentGuestToggleProps = {
  comment: Comment
  context: TicketContext
  /** Appelé après chaque essai : vrai quand le serveur a refusé ou échoué */
  onFailure: (failed: boolean) => void
}

/** Propriétés du champ d'ajout d'un commentaire */
export type CommentComposerProps = {
  context: TicketContext
  mutations: RelatedMutations
}

/** Propriétés d'une section qui s'appuie sur les mutations liées au ticket */
export type RelatedSectionProps = {
  context: TicketContext
}

/** Propriétés d'une pièce jointe */
export type AttachmentItemProps = {
  attachment: Attachment
  context: TicketContext
  mutations: RelatedMutations
}

/** Propriétés d'un lien */
export type LinkItemProps = {
  link: IssueLink
  context: TicketContext
  mutations: RelatedMutations
}

/** Propriétés de l'ajout d'un lien */
export type AddLinkFormProps = {
  mutations: RelatedMutations
  /** Projet du ticket : un numéro seul saisi s'y résout d'abord */
  projectId: string
}

/** Propriétés de la liste des envois en cours */
export type UploadListProps = {
  uploads: readonly UploadEntry[]
  onCancel: (id: string) => void
  onDismiss: (id: string) => void
}

/** Envoi de pièce jointe en cours ou refusé */
export type UploadEntry = {
  id: string
  fileName: string
  progress: UploadProgress
  /** Refus de l'envoi ; nul tant qu'il est en cours */
  error: Error | null
}

/** Ce que renvoie le hook des envois */
export type UploadsState = {
  uploads: UploadEntry[]
  start: (files: readonly File[]) => void
  cancel: (id: string) => void
  dismiss: (id: string) => void
}

/** Propriétés de la ligne d'un champ de la colonne latérale */
export type FieldRowProps = {
  label: string
  /** Détermine si la valeur est modifiable sur place */
  editable: boolean
  /** Rendu de la valeur en lecture */
  display: ReactNode
  /** Rendu de l'éditeur ; reçoit de quoi fermer la ligne */
  renderEditor: (close: () => void) => ReactNode
  /** Nom de l'action de modification pour les lecteurs d'écran */
  editLabel: string
  /** Action directe affichée avant « Modifier », toujours visible ; absente, rien */
  action?: FieldRowAction
}

/** Action directe d'une ligne de la colonne latérale, sans passer par l'éditeur */
export type FieldRowAction = {
  label: string
  onClick: () => void
  disabled?: boolean
}

/** Ligne d'historique rédigée */
export type HistoryLine = {
  summary: string
  /** Avant et après d'un champ simple */
  detail?: string
  /** Vrai quand le système a fait le changement : la ligne se lit sans auteur */
  system?: boolean
}

/** Propriétés de l'éditeur sur place */
export type InlineFormProps = {
  children: ReactNode
  pending: boolean
  onSave: () => void
  onCancel: () => void
}

/** Propriétés de l'éditeur sur place du responsable */
export type AssigneeEditorProps = {
  projectId: string
  label: string
  /** Responsable actuel ; nul sans responsable */
  current: UserRef | null
  /** La personne connectée à épingler, quand elle est proposée */
  self: UserRef | null
  saving: boolean
  /** Enregistre le responsable choisi (nul : personne) ; vrai quand le serveur l'a accepté */
  onSave: (assigneeId: string | null) => Promise<boolean>
  close: () => void
}

/** Propriétés d'une ligne à choix unique */
export type SelectRowProps = {
  label: string
  editLabel: string
  editable: boolean
  display: ReactNode
  options: readonly SelectOption[]
  /** Valeur courante : la valeur de l'option choisie, vide pour « aucun » */
  value: string
  saving: boolean
  /** Enregistre la valeur choisie ; vrai quand le serveur l'a acceptée */
  onSave: (value: string) => Promise<boolean>
  /** Action directe affichée avant « Modifier » */
  action?: FieldRowAction
}

/** Propriétés de la ligne d'une date de la colonne latérale */
export type DateRowProps = {
  label: string
  /** Texte affiché quand il n'y a pas de date */
  emptyText: string
  /** Date au format `AAAA-MM-JJ` ; nulle sans date */
  value: string | null
  editable: boolean
  saving: boolean
  /** Enregistre la date, ou `null` pour l'effacer ; vrai quand le serveur l'a acceptée */
  onSave: (value: string | null) => Promise<boolean>
}

/** Propriétés de l'éditeur d'une date */
export type DateEditorProps = {
  label: string
  value: string
  saving: boolean
  onSave: (value: string) => Promise<boolean>
  close: () => void
}

/** Propriétés de l'éditeur des points */
export type PointsEditorProps = {
  value: number | null
  saving: boolean
  onSave: (value: number | null) => Promise<boolean>
  close: () => void
}

/** Propriétés de l'éditeur des étiquettes */
export type LabelsEditorProps = {
  labels: readonly string[]
  saving: boolean
  onSave: (labels: string[]) => Promise<boolean>
  close: () => void
}

/** Propriétés de la ligne d'un champ personnalisé */
export type CustomFieldRowProps = {
  field: FieldDefinition
  context: TicketContext
}

/** Propriétés de l'éditeur d'un champ personnalisé */
export type CustomFieldEditorProps = {
  field: FieldDefinition
  /** Valeur que le ticket sert ; absente quand le champ n'est pas renseigné */
  value: CustomValue | undefined
  saving: boolean
  onSave: (value: unknown) => Promise<boolean>
  close: () => void
}

/** Propriétés de la fiche d'un ticket */
export type TicketViewProps = {
  project: Project
  issue: Issue
}
