// -- Imports bibliothèques --
import type {
  AutomationAction,
  AutomationConditions,
  AutomationFailure,
  AutomationProblem,
  AutomationTrigger,
} from '@jalon/shared'

/** Exécutions par projet et par minute : au-delà, une exécution est abandonnée, et l'abandon noté une fois. */
export const AUTOMATION_RATE_PER_MINUTE = 60
/** Le journal garde les exécutions de ce nombre de jours, et au plus `RUNS_KEPT_PER_RULE` par règle. */
export const RUNS_RETENTION_DAYS = 30
export const RUNS_KEPT_PER_RULE = 200
/** Exécutions servies par `GET :ruleId/runs`. */
export const RUNS_LISTED = 50

/** Ce qu'une règle fait, relu depuis la base : déclencheur, conditions et actions dans l'ordre. */
export type RuleDefinition = {
  trigger: AutomationTrigger
  conditions: AutomationConditions
  actions: AutomationAction[]
}

/** Une règle telle que la base la garde ; `definition` est nulle quand le JSON ne se relit pas. */
export type RuleRecord = {
  id: string
  projectId: string
  name: string
  enabled: boolean
  position: number
  definition: RuleDefinition | null
  createdAt: Date
  updatedAt: Date
}

export type RunOutcome = 'ok' | 'failed'

/** Une exécution telle que le journal la sert ; une exécution restée en cours se lit comme interrompue. */
export type RunView = {
  id: string
  at: Date
  issueKey: string
  outcome: RunOutcome
  reason: AutomationFailure | null
}

/** Une règle telle que l'API la sert, avec ce qui la rend inapplicable et sa dernière exécution. */
export type RuleView = {
  id: string
  name: string
  enabled: boolean
  position: number
  trigger: AutomationTrigger
  conditions: AutomationConditions
  actions: AutomationAction[]
  problems: AutomationProblem[]
  lastRun: RunView | null
  createdAt: Date
  updatedAt: Date
}

/** Le résultat d'une action : faite (ou sans objet), ou en échec avec un motif court qui arrête les suivantes. */
export type ActionResult = { ok: true } | { ok: false; reason: AutomationFailure }

/** La règle qui agit : de quoi nommer ses changements dans l'historique et ses notifications. */
export type ActingRule = { id: string; name: string; projectId: string }
