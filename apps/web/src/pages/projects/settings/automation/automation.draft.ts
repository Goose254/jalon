// -- Imports bibliothèques --
import type { AutomationAction, AutomationActionType, AutomationTrigger } from '@jalon/shared'

// -- Imports internes --
import type {
  ActionDraft,
  ConditionsDraft,
  RuleDraft,
  TriggerDraft,
} from '@/pages/projects/settings/automation/automation.types'
import type { AutomationRuleInput } from '@/types/automation/automation.types'

let nextKey: number = 0

/** Clé locale d'une action, stable tant que le formulaire est ouvert. */
const actionKey = (): string => {
  nextKey += 1

  return `action-${String(nextKey)}`
}

/** Action vierge d'un type : chaque paramètre a une valeur de départ, la cible par défaut est le responsable. */
export const blankAction = (type: AutomationActionType = 'assign'): ActionDraft => ({
  key: actionKey(),
  type,
  to: 'lead',
  userId: '',
  statusId: '',
  priority: 'high',
  label: '',
  days: '1',
  text: '',
})

export const BLANK_TRIGGER: TriggerDraft = {
  type: 'issue.created',
  toStatusId: '',
  toCategory: '',
  when: 'before',
  days: '2',
}

const BLANK_CONDITIONS: ConditionsDraft = {
  typeIds: [],
  priorities: [],
  label: '',
  categories: [],
  subtask: '',
  unassigned: false,
}

/** Formulaire vide : une règle à la création d'un ticket, avec une action à choisir. */
export const blankDraft = (): RuleDraft => ({
  name: '',
  trigger: BLANK_TRIGGER,
  conditions: BLANK_CONDITIONS,
  actions: [blankAction()],
})

const triggerDraft = (trigger: AutomationTrigger): TriggerDraft => {
  switch (trigger.type) {
    case 'issue.transitioned':
      return {
        ...BLANK_TRIGGER,
        type: trigger.type,
        toStatusId: trigger.toStatusId ?? '',
        toCategory: trigger.toCategory ?? '',
      }
    case 'issue.stale':
      return { ...BLANK_TRIGGER, type: trigger.type, days: String(trigger.days) }
    case 'issue.due':
      return {
        ...BLANK_TRIGGER,
        type: trigger.type,
        when: trigger.when,
        days: String(trigger.days),
      }
    default:
      return { ...BLANK_TRIGGER, type: trigger.type }
  }
}

const actionDraft = (action: AutomationAction): ActionDraft => {
  const blank: ActionDraft = blankAction(action.type)
  switch (action.type) {
    case 'assign':
    case 'notify':
      return { ...blank, to: action.to, userId: action.userId ?? '' }
    case 'transition':
      return { ...blank, statusId: action.statusId }
    case 'priority':
      return { ...blank, priority: action.priority }
    case 'label.add':
    case 'label.remove':
      return { ...blank, label: action.label }
    case 'due':
      return { ...blank, days: String(action.days) }
    case 'comment':
      return { ...blank, text: action.text }
  }
}

/** Formulaire d'une règle existante ; `name` remplace son nom (copie). */
export const draftOf = (rule: AutomationRuleInput, name: string = rule.name): RuleDraft => ({
  name,
  trigger: triggerDraft(rule.trigger),
  conditions: {
    typeIds: rule.conditions.typeIds ?? [],
    priorities: rule.conditions.priorities ?? [],
    label: rule.conditions.label ?? '',
    categories: rule.conditions.categories ?? [],
    subtask: rule.conditions.subtask === undefined ? '' : rule.conditions.subtask ? 'yes' : 'no',
    unassigned: rule.conditions.unassigned === true,
  },
  actions: rule.actions.map(actionDraft),
})
