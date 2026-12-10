// -- Imports bibliothèques --
import {
  AUTOMATION_COMMENT_MAX,
  AUTOMATION_DUE_DAYS,
  AUTOMATION_DUE_OFFSET_MAX,
  AUTOMATION_RULE_NAME_MAX,
  AUTOMATION_STALE_DAYS,
  automationActionSchema,
  automationRuleSchema,
  type AutomationAction,
  type AutomationConditions,
  type AutomationTrigger,
} from '@jalon/shared'

// -- Imports internes --
import type {
  ActionDraft,
  ConditionsDraft,
  DraftErrors,
  RuleDraft,
  TriggerDraft,
  ValidationKey,
} from '@/pages/projects/settings/automation/automation.types'
import type { AutomationRule, AutomationRuleInput } from '@/types/automation/automation.types'

/** Nombre entier saisi dans les bornes, ou null. */
const whole = (text: string, min: number, max: number): number | null => {
  if (!/^\d+$/.test(text.trim())) {
    return null
  }
  const value: number = Number(text.trim())

  return value >= min && value <= max ? value : null
}

const triggerOf = (draft: TriggerDraft, errors: DraftErrors): AutomationTrigger | null => {
  switch (draft.type) {
    case 'issue.transitioned':
      return {
        type: draft.type,
        toStatusId: draft.toStatusId === '' ? null : draft.toStatusId,
        toCategory: draft.toCategory === '' ? null : draft.toCategory,
      }
    case 'issue.stale': {
      const days: number | null = whole(
        draft.days,
        AUTOMATION_STALE_DAYS.min,
        AUTOMATION_STALE_DAYS.max,
      )
      if (days === null) {
        errors['trigger.days'] = 'staleDays'

        return null
      }

      return { type: draft.type, days }
    }
    case 'issue.due': {
      const days: number | null = whole(
        draft.days,
        AUTOMATION_DUE_DAYS.min,
        AUTOMATION_DUE_DAYS.max,
      )
      if (days === null) {
        errors['trigger.days'] = 'dueDays'

        return null
      }

      return { type: draft.type, when: draft.when, days }
    }
    default:
      return { type: draft.type }
  }
}

const conditionsOf = (draft: ConditionsDraft): AutomationConditions => ({
  ...(draft.typeIds.length > 0 ? { typeIds: draft.typeIds } : {}),
  ...(draft.priorities.length > 0 ? { priorities: draft.priorities } : {}),
  ...(draft.label.trim() !== '' ? { label: draft.label.trim() } : {}),
  ...(draft.categories.length > 0 ? { categories: draft.categories } : {}),
  ...(draft.subtask === '' ? {} : { subtask: draft.subtask === 'yes' }),
  ...(draft.unassigned ? { unassigned: true as const } : {}),
})

/** Corps d'une action avant relecture par le catalogue partagé. */
type ActionBody = Record<string, unknown>

const actionOf = (draft: ActionDraft, index: number, errors: DraftErrors): ActionBody | null => {
  const path: string = `actions.${String(index)}`
  const fail = (field: string, message: ValidationKey): null => {
    errors[`${path}.${field}`] = message

    return null
  }
  switch (draft.type) {
    case 'assign':
    case 'notify': {
      if (draft.to === 'user' && draft.userId === '') {
        return fail('userId', 'person')
      }

      return { type: draft.type, to: draft.to, userId: draft.to === 'user' ? draft.userId : null }
    }
    case 'transition':
      return draft.statusId === ''
        ? fail('statusId', 'status')
        : { type: draft.type, statusId: draft.statusId }
    case 'priority':
      return { type: draft.type, priority: draft.priority }
    case 'label.add':
    case 'label.remove':
      return draft.label.trim() === ''
        ? fail('label', 'label')
        : { type: draft.type, label: draft.label.trim() }
    case 'due': {
      const days: number | null = whole(draft.days, 0, AUTOMATION_DUE_OFFSET_MAX)

      return days === null ? fail('days', 'offset') : { type: draft.type, days }
    }
    case 'comment':
      return draft.text.trim() === ''
        ? fail('text', 'text')
        : draft.text.length > AUTOMATION_COMMENT_MAX
          ? fail('text', 'textLong')
          : { type: draft.type, text: draft.text }
  }
}

/**
 * Corps d'API d'un formulaire, ou ses erreurs par champ (clés de `automation.validation`). Le catalogue partagé
 * relit le résultat : ce qu'il refuse encore se signale sur la règle entière.
 */
export const inputOf = (
  draft: RuleDraft,
): { input: AutomationRuleInput; errors: null } | { input: null; errors: DraftErrors } => {
  const errors: DraftErrors = {}
  const name: string = draft.name.trim()
  if (name === '') {
    errors['name'] = 'name'
  } else if (name.length > AUTOMATION_RULE_NAME_MAX) {
    errors['name'] = 'nameLong'
  }
  const trigger: AutomationTrigger | null = triggerOf(draft.trigger, errors)
  const actions: (ActionBody | null)[] = draft.actions.map(
    (action: ActionDraft, index: number): ActionBody | null => actionOf(action, index, errors),
  )
  if (draft.actions.length === 0) {
    errors['actions'] = 'actions'
  }
  if (Object.keys(errors).length > 0 || trigger === null) {
    return { input: null, errors }
  }
  const parsed = automationRuleSchema.safeParse({
    name,
    trigger,
    conditions: conditionsOf(draft.conditions),
    actions,
  })

  return parsed.success
    ? { input: parsed.data, errors: null }
    : { input: null, errors: { rule: 'rule' } }
}

/**
 * Règle telle que l'aperçu la lit pendant la saisie : un nombre de jours illisible compte pour zéro, une action
 * incomplète n'apparaît pas encore.
 */
export const previewOf = (
  draft: RuleDraft,
): Pick<AutomationRuleInput, 'trigger' | 'conditions' | 'actions'> => {
  const ignored: DraftErrors = {}
  const days: number = Number.parseInt(draft.trigger.days, 10)
  const trigger: AutomationTrigger = triggerOf(
    { ...draft.trigger, days: Number.isNaN(days) ? '0' : String(Math.max(days, 0)) },
    ignored,
  ) ?? { type: 'issue.created' }
  const actions: AutomationAction[] = draft.actions.flatMap(
    (action: ActionDraft, index: number): AutomationAction[] => {
      const parsed = automationActionSchema.safeParse(actionOf(action, index, ignored))

      return parsed.success ? [parsed.data] : []
    },
  )

  return { trigger, conditions: conditionsOf(draft.conditions), actions }
}

/** Ce qui change entre le formulaire et la règle servie ; vide quand rien ne change. */
export const changeOf = (
  input: AutomationRuleInput,
  rule: AutomationRule,
): Partial<AutomationRuleInput> => {
  const change: Partial<AutomationRuleInput> = {}
  if (input.name !== rule.name) {
    change.name = input.name
  }
  for (const key of ['trigger', 'conditions', 'actions'] as const) {
    if (JSON.stringify(input[key]) !== JSON.stringify(rule[key])) {
      Object.assign(change, { [key]: input[key] })
    }
  }

  return change
}

/** Déplace une action d'un cran dans la liste, sans rien faire au bout. */
export const moveAction = (
  actions: readonly ActionDraft[],
  index: number,
  delta: -1 | 1,
): ActionDraft[] => {
  const target: number = index + delta
  if (target < 0 || target >= actions.length) {
    return [...actions]
  }
  const next: ActionDraft[] = [...actions]
  const moved: ActionDraft | undefined = next[index]
  const other: ActionDraft | undefined = next[target]
  if (moved === undefined || other === undefined) {
    return next
  }
  next[index] = other
  next[target] = moved

  return next
}

/** Bascule une valeur dans une liste de choix. */
export const toggled = <Value>(list: readonly Value[], value: Value, on: boolean): Value[] =>
  on
    ? [...list.filter((item: Value): boolean => item !== value), value]
    : list.filter((item: Value): boolean => item !== value)
