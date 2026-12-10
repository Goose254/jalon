// -- Imports bibliothèques --
import type {
  AutomationActionType,
  AutomationTriggerType,
  IssuePriority,
  IssueStatusCategory,
} from '@jalon/shared'
import type { TFunction } from 'i18next'

// -- Imports internes --
import type { AutomationRule, AutomationRun } from '@/types/automation/automation.types'
import type { UserRef } from '@/types/issues/issues.types'
import type { IssueStatus, IssueType } from '@/types/workflow/workflow.types'

/** Traduction que lit la phrase d'une règle : les réglages du projet, et les libellés des tickets */
export type SentenceT = TFunction<readonly ['projectSettings', 'tickets']>

/** Statut ou type du projet, tel que la phrase le nomme */
export type NamedRef = Pick<IssueStatus | IssueType, 'id' | 'name'>

/** Personne du projet, telle que la phrase la nomme */
export type PersonRef = Pick<UserRef, 'id' | 'displayName'>

/** Ce que la phrase d'une règle nomme : les statuts, les types et les personnes du projet */
export type SentenceContext = {
  statuses: readonly NamedRef[]
  types: readonly NamedRef[]
  people: readonly PersonRef[]
}

/** Déclencheur en cours de saisie : chaque paramètre a sa valeur de champ, même quand le type ne s'en sert pas */
export type TriggerDraft = {
  type: AutomationTriggerType
  /** Statut visé ; vide pour n'importe lequel */
  toStatusId: string
  /** Catégorie visée ; vide pour n'importe laquelle */
  toCategory: IssueStatusCategory | ''
  when: 'before' | 'after'
  days: string
}

/** Conditions en cours de saisie ; une liste vide ou un champ vide ne filtre rien */
export type ConditionsDraft = {
  typeIds: string[]
  priorities: IssuePriority[]
  label: string
  categories: IssueStatusCategory[]
  /** `yes` : seulement les sous-tâches ; `no` : jamais une sous-tâche ; vide : indifférent */
  subtask: '' | 'yes' | 'no'
  unassigned: boolean
}

/** Action en cours de saisie : `key` la suit quand elle change de place */
export type ActionDraft = {
  key: string
  type: AutomationActionType
  to: string
  userId: string
  statusId: string
  priority: IssuePriority
  label: string
  days: string
  text: string
}

/** Valeurs du formulaire d'une règle */
export type RuleDraft = {
  name: string
  trigger: TriggerDraft
  conditions: ConditionsDraft
  actions: ActionDraft[]
}

/** Message de validation : clé sous `automation.validation` */
export type ValidationKey =
  | 'name'
  | 'nameLong'
  | 'staleDays'
  | 'dueDays'
  | 'person'
  | 'status'
  | 'label'
  | 'offset'
  | 'text'
  | 'textLong'
  | 'actions'
  | 'rule'

/** Messages de validation par chemin de champ (`name`, `trigger.days`, `actions.0.label`...) */
export type DraftErrors = Partial<Record<string, ValidationKey>>

/** Cible de la boîte d'édition : une règle à modifier ou à dupliquer, ou un brouillon d'exemple à créer */
export type RuleTarget =
  | { kind: 'edit'; rule: AutomationRule }
  | { kind: 'duplicate'; rule: AutomationRule }
  | { kind: 'example'; draft: RuleDraft }

/** Propriétés de la liste des règles */
export type RulesTableProps = {
  rules: AutomationRule[]
  context: SentenceContext
  busy: boolean
  onMove: (rule: AutomationRule, delta: -1 | 1) => void
  onToggle: (rule: AutomationRule) => void
  onEdit: (rule: AutomationRule) => void
  onDuplicate: (rule: AutomationRule) => void
  onRuns: (rule: AutomationRule) => void
  onDelete: (rule: AutomationRule) => void
}

/** Exemple proposé par l'état vide : la clé de son libellé et le formulaire qu'il pré-remplit */
export type RuleExample = {
  key: 'closeParent' | 'assignLead' | 'warnDue'
  draft: RuleDraft
}

/** Propriétés de l'état vide, qui propose des exemples prêts à adapter */
export type RuleExamplesProps = {
  /** Statuts du projet : l'exemple « fermer le parent » vise le premier statut terminé */
  statuses: readonly Pick<IssueStatus, 'id' | 'category'>[]
  onPick: (draft: RuleDraft) => void
}

/** Propriétés de la boîte d'ajout, de modification ou de copie d'une règle */
export type RuleDialogProps = {
  projectId: string
  target: RuleTarget | null
  context: SentenceContext
  opened: boolean
  onClose: () => void
}

/** Propriétés communes des blocs du formulaire d'une règle */
export type RuleFieldsProps = {
  draft: RuleDraft
  context: SentenceContext
  errors: DraftErrors
  onChange: (draft: RuleDraft) => void
}

/** Propriétés des champs d'une action */
export type ActionFieldsProps = {
  action: ActionDraft
  index: number
  context: SentenceContext
  errors: DraftErrors
  onChange: (patch: Partial<ActionDraft>) => void
}

/** Propriétés de la boîte de suppression d'une règle */
export type DeleteRuleDialogProps = {
  projectId: string
  rule: AutomationRule | null
  opened: boolean
  onClose: () => void
}

/** Propriétés du journal d'une règle */
export type RunsDialogProps = {
  projectId: string
  rule: AutomationRule | null
  opened: boolean
  onClose: () => void
}

/** Propriétés de la cellule de la dernière exécution */
export type LastRunProps = {
  run: AutomationRun | null
}
