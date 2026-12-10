/*
 * Catalogue des règles d'automatisation d'un projet : un déclencheur, des conditions facultatives et une à trois
 * actions, choisis dans une liste fixe. Le serveur et l'interface lisent les mêmes schémas ; une règle ne porte ni
 * expression ni script, et aucune action n'appelle le réseau.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { ISSUE_LABEL_MAX_LENGTH, ISSUE_PRIORITIES, ISSUE_STATUS_CATEGORIES } from './issues.js'

/** Règles par projet. */
export const AUTOMATION_RULES_MAX = 30
export const AUTOMATION_RULE_NAME_MAX = 80
export const AUTOMATION_ACTIONS_MAX = 3
export const AUTOMATION_COMMENT_MAX = 1000
/** Types qu'une condition sur le type de ticket retient au plus. */
export const AUTOMATION_TYPE_CONDITIONS_MAX = 20
/** Bornes en jours : ticket sans changement, échéance proche ou dépassée, échéance posée par une action. */
export const AUTOMATION_STALE_DAYS = { min: 1, max: 365 } as const
export const AUTOMATION_DUE_DAYS = { min: 0, max: 30 } as const
export const AUTOMATION_DUE_OFFSET_MAX = 365

export const AUTOMATION_TRIGGER_TYPES = [
  'issue.created',
  'issue.transitioned',
  'issue.assigned',
  'subtasks.done',
  'issue.stale',
  'issue.due',
] as const

export type AutomationTriggerType = (typeof AUTOMATION_TRIGGER_TYPES)[number]

/** Déclencheurs évalués par la tâche planifiée, et non à la suite d'un changement. */
export const AUTOMATION_SCHEDULED_TRIGGERS = ['issue.stale', 'issue.due'] as const

export const AUTOMATION_ACTION_TYPES = [
  'assign',
  'transition',
  'priority',
  'label.add',
  'label.remove',
  'due',
  'comment',
  'notify',
] as const

export type AutomationActionType = (typeof AUTOMATION_ACTION_TYPES)[number]

export const AUTOMATION_ASSIGN_TARGETS = ['user', 'lead', 'reporter', 'nobody'] as const
export const AUTOMATION_NOTIFY_TARGETS = ['assignee', 'lead', 'reporter', 'user'] as const
export type AutomationAssignTarget = (typeof AUTOMATION_ASSIGN_TARGETS)[number]
export type AutomationNotifyTarget = (typeof AUTOMATION_NOTIFY_TARGETS)[number]

/** Ce qui rend une règle enregistrée inapplicable : un statut, un type ou un membre qui n'est plus là. */
export const AUTOMATION_PROBLEMS = ['status_missing', 'type_missing', 'member_unavailable'] as const

export type AutomationProblem = (typeof AUTOMATION_PROBLEMS)[number]

/** Motifs courts d'une exécution en échec, affichés dans le journal des exécutions. */
export const AUTOMATION_FAILURES = [
  'status_missing',
  'no_transition',
  'member_unavailable',
  'no_lead',
  'no_reporter',
  'no_assignee',
  'not_reader',
  'issue_archived',
  'issue_missing',
  'rejected',
  'stale',
  'rate_limited',
  'interrupted',
  'error',
] as const

export type AutomationFailure = (typeof AUTOMATION_FAILURES)[number]

const id = z.uuid()
const category = z.enum(ISSUE_STATUS_CATEGORIES)
const label = z.string().trim().min(1).max(ISSUE_LABEL_MAX_LENGTH)

export const automationTriggerSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('issue.created') }).strict(),
  z
    .object({
      type: z.literal('issue.transitioned'),
      /** Nul : vers n'importe quel statut. */
      toStatusId: id.nullable(),
      toCategory: category.nullable(),
    })
    .strict(),
  z.object({ type: z.literal('issue.assigned') }).strict(),
  z.object({ type: z.literal('subtasks.done') }).strict(),
  z
    .object({
      type: z.literal('issue.stale'),
      days: z.int().min(AUTOMATION_STALE_DAYS.min).max(AUTOMATION_STALE_DAYS.max),
    })
    .strict(),
  z
    .object({
      type: z.literal('issue.due'),
      /** `before` : l'échéance tombe dans `days` jours ou moins ; `after` : elle est dépassée d'au moins `days` jours. */
      when: z.enum(['before', 'after']),
      days: z.int().min(AUTOMATION_DUE_DAYS.min).max(AUTOMATION_DUE_DAYS.max),
    })
    .strict(),
])

export type AutomationTrigger = z.infer<typeof automationTriggerSchema>

/** Conditions d'une règle : toutes doivent tenir ; une condition absente ne filtre rien. */
export const automationConditionsSchema = z
  .object({
    typeIds: z.array(id).min(1).max(AUTOMATION_TYPE_CONDITIONS_MAX).optional(),
    priorities: z.array(z.enum(ISSUE_PRIORITIES)).min(1).optional(),
    label: label.optional(),
    categories: z.array(category).min(1).optional(),
    /** Vrai : seulement les sous-tâches ; faux : jamais une sous-tâche. */
    subtask: z.boolean().optional(),
    unassigned: z.literal(true).optional(),
  })
  .strict()

export type AutomationConditions = z.infer<typeof automationConditionsSchema>

export const automationActionSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('assign'),
      to: z.enum(AUTOMATION_ASSIGN_TARGETS),
      /** Le membre désigné, pour `to: 'user'` seulement. */
      userId: id.nullable(),
    })
    .strict(),
  z.object({ type: z.literal('transition'), statusId: id }).strict(),
  z.object({ type: z.literal('priority'), priority: z.enum(ISSUE_PRIORITIES) }).strict(),
  z.object({ type: z.literal('label.add'), label }).strict(),
  z.object({ type: z.literal('label.remove'), label }).strict(),
  z
    .object({ type: z.literal('due'), days: z.int().min(0).max(AUTOMATION_DUE_OFFSET_MAX) })
    .strict(),
  z
    .object({
      type: z.literal('comment'),
      text: z.string().trim().min(1).max(AUTOMATION_COMMENT_MAX),
    })
    .strict(),
  z
    .object({
      type: z.literal('notify'),
      to: z.enum(AUTOMATION_NOTIFY_TARGETS),
      userId: id.nullable(),
    })
    .strict(),
])

export type AutomationAction = z.infer<typeof automationActionSchema>

/** Vrai quand l'action désigne un membre exactement quand sa cible le demande. */
const targetsMember = (action: AutomationAction): boolean =>
  action.type !== 'assign' && action.type !== 'notify'
    ? true
    : (action.to === 'user') === (action.userId !== null)

/** Les champs de la définition d'une règle : le nom, le déclencheur, les conditions et les actions dans l'ordre. */
export const automationRuleShape = {
  name: z.string().trim().min(1).max(AUTOMATION_RULE_NAME_MAX),
  trigger: automationTriggerSchema,
  conditions: automationConditionsSchema,
  actions: z.array(automationActionSchema).min(1).max(AUTOMATION_ACTIONS_MAX),
}

/** Signale chaque action qui désigne un membre sans que sa cible le demande, ou l'inverse. */
export const checkActionTargets = (
  rule: { actions?: AutomationAction[] | undefined },
  context: z.RefinementCtx,
): void => {
  rule.actions?.forEach((action, index) => {
    if (!targetsMember(action)) {
      context.addIssue({ code: 'custom', path: ['actions', index, 'userId'], message: 'member' })
    }
  })
}

/** La définition complète d'une règle, telle qu'on l'écrit. */
export const automationRuleSchema = z
  .object(automationRuleShape)
  .strict()
  .superRefine(checkActionTargets)

export type AutomationRule = z.infer<typeof automationRuleSchema>

/** Les références au projet que porte une règle : statuts, types et membres désignés. */
export const automationRuleRefs = (
  rule: Pick<AutomationRule, 'trigger' | 'conditions' | 'actions'>,
): { statusIds: string[]; typeIds: string[]; userIds: string[] } => {
  const statusIds = new Set<string>()
  const userIds = new Set<string>()
  if (rule.trigger.type === 'issue.transitioned' && rule.trigger.toStatusId !== null) {
    statusIds.add(rule.trigger.toStatusId)
  }
  for (const action of rule.actions) {
    if (action.type === 'transition') {
      statusIds.add(action.statusId)
    }
    if ((action.type === 'assign' || action.type === 'notify') && action.userId !== null) {
      userIds.add(action.userId)
    }
  }

  return {
    statusIds: [...statusIds],
    typeIds: [...new Set(rule.conditions.typeIds ?? [])],
    userIds: [...userIds],
  }
}
