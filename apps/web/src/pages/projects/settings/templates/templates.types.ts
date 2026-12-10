// -- Imports internes --
import type { EditorSnapshot } from '@/components/ui/organisms/types/editor.types'
import type { IssueTemplate } from '@/types/templates/templates.types'
import type { IssueType } from '@/types/workflow/workflow.types'

/** Cible de la boîte d'édition : un modèle à modifier, ou à dupliquer ; aucune cible pour une création */
export type TemplateTarget = {
  template: IssueTemplate
  /** Vrai pour une copie : la boîte crée un nouveau modèle à partir de celui-ci */
  duplicate: boolean
}

/** Valeurs du formulaire d'un modèle ; une priorité vide veut dire aucune */
export type TemplateDraft = {
  name: string
  summary: string
  typeId: string
  titlePrefix: string
  description: EditorSnapshot
  priority: string
  labels: string[]
  isDefault: boolean
}

/** Propriétés de la liste des modèles */
export type TemplatesTableProps = {
  templates: IssueTemplate[]
  /** Types du projet ; nuls tant qu'ils ne sont pas chargés */
  types: IssueType[] | null
  onMove: (template: IssueTemplate, delta: -1 | 1) => void
  onEdit: (template: IssueTemplate) => void
  onDuplicate: (template: IssueTemplate) => void
  onToggleDefault: (template: IssueTemplate) => void
  onDelete: (template: IssueTemplate) => void
}

/** Propriétés de la boîte d'ajout, de modification ou de copie d'un modèle */
export type TemplateDialogProps = {
  projectId: string
  target: TemplateTarget | null
  types: IssueType[]
  opened: boolean
  onClose: () => void
}

/** Propriétés des champs du formulaire d'un modèle */
export type TemplateFormFieldsProps = {
  draft: TemplateDraft
  types: IssueType[]
  /** Message sous le nom : nom absent ou déjà pris */
  nameError?: string
  /** Message sous la description : contenu que le schéma refuse */
  descriptionError?: string
  onChange: (patch: Partial<TemplateDraft>) => void
}

/** Propriétés de la boîte de suppression d'un modèle */
export type DeleteTemplateDialogProps = {
  projectId: string
  template: IssueTemplate | null
  opened: boolean
  onClose: () => void
}
