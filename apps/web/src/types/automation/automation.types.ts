// -- Imports bibliothèques --
import type {
  AutomationAction,
  AutomationConditions,
  AutomationFailure,
  AutomationProblem,
  AutomationTrigger,
} from '@jalon/shared'

/** Une exécution d'une règle : quand, sur quel ticket, et son issue */
export type AutomationRun = {
  id: string
  at: string
  issueKey: string
  outcome: 'ok' | 'failed'
  /** Motif court d'un échec ; nul pour une exécution réussie */
  reason: AutomationFailure | null
}

/** Règle d'automatisation d'un projet, telle que l'API la sert */
export type AutomationRule = {
  id: string
  name: string
  enabled: boolean
  position: number
  trigger: AutomationTrigger
  conditions: AutomationConditions
  actions: AutomationAction[]
  /** Ce qui rend la règle inapplicable depuis son écriture : elle est « à corriger » */
  problems: AutomationProblem[]
  lastRun: AutomationRun | null
  createdAt: string
  updatedAt: string
}

/** Corps de création ou de modification complète d'une règle */
export type AutomationRuleInput = {
  name: string
  trigger: AutomationTrigger
  conditions: AutomationConditions
  actions: AutomationAction[]
}

/** Variables de la modification d'une règle */
export type UpdateAutomationRuleInput = {
  id: string
  change: Partial<AutomationRuleInput>
}

/** Variables de l'activation ou de la désactivation d'une règle */
export type AutomationEnabledInput = {
  id: string
  enabled: boolean
}
