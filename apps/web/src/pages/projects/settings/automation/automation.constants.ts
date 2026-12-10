// -- Imports bibliothèques --
import type { AutomationActionType, AutomationTriggerType } from '@jalon/shared'

/** Clé du libellé de chaque déclencheur sous `automation.triggerTypes` (les clés i18next ne prennent pas de point). */
export const TRIGGER_LABEL = {
  'issue.created': 'created',
  'issue.transitioned': 'transitioned',
  'issue.assigned': 'assigned',
  'subtasks.done': 'subtasksDone',
  'issue.stale': 'stale',
  'issue.due': 'due',
} as const satisfies Record<AutomationTriggerType, string>

/** Clé du libellé de chaque action sous `automation.actionTypes`. */
export const ACTION_LABEL = {
  assign: 'assign',
  transition: 'transition',
  priority: 'priority',
  'label.add': 'labelAdd',
  'label.remove': 'labelRemove',
  due: 'due',
  comment: 'comment',
  notify: 'notify',
} as const satisfies Record<AutomationActionType, string>
