// -- Imports bibliothèques --
import type {
  AutomationAction,
  AutomationConditions,
  AutomationTrigger,
  IssuePriority,
  IssueStatusCategory,
} from '@jalon/shared'

// -- Imports internes --
import type {
  NamedRef,
  PersonRef,
  SentenceContext,
  SentenceT,
} from '@/pages/projects/settings/automation/automation.types'
import type { AutomationRuleInput } from '@/types/automation/automation.types'

/** Nom entre guillemets d'un statut ou d'un type ; une référence disparue se lit comme telle. */
const quoted = (
  t: SentenceT,
  list: readonly NamedRef[],
  id: string,
  missing: 'missingStatus' | 'missingType',
): string => {
  const found: NamedRef | undefined = list.find((item: NamedRef): boolean => item.id === id)

  return found === undefined
    ? t(`automation.sentence.${missing}`)
    : t('automation.sentence.quoted', { name: found.name })
}

const person = (t: SentenceT, context: SentenceContext, id: string | null): string => {
  const found: PersonRef | undefined = context.people.find(
    (candidate: PersonRef): boolean => candidate.id === id,
  )

  return found === undefined ? t('automation.sentence.missingPerson') : found.displayName
}

/** « a, b ou c » : la conjonction ne relie que les deux derniers termes. */
const listOf = (t: SentenceT, parts: readonly string[], link: 'or' | 'and'): string => {
  if (parts.length <= 1) {
    return parts[0] ?? ''
  }

  return `${parts.slice(0, -1).join(', ')}${t(`automation.sentence.${link}`)}${parts[parts.length - 1] ?? ''}`
}

const triggerText = (
  t: SentenceT,
  trigger: AutomationTrigger,
  context: SentenceContext,
): string => {
  switch (trigger.type) {
    case 'issue.transitioned':
      if (trigger.toStatusId !== null) {
        return t('automation.sentence.trigger.toStatus', {
          status: quoted(t, context.statuses, trigger.toStatusId, 'missingStatus'),
        })
      }
      if (trigger.toCategory !== null) {
        return t('automation.sentence.trigger.toCategory', {
          category: t(`tickets:category.${trigger.toCategory}`),
        })
      }

      return t('automation.sentence.trigger.transitioned')
    case 'issue.stale':
      return t('automation.sentence.trigger.stale', { count: trigger.days })
    case 'issue.due':
      return trigger.when === 'before'
        ? t('automation.sentence.trigger.dueBefore', { count: trigger.days })
        : t('automation.sentence.trigger.dueAfter', { count: trigger.days })
    case 'issue.created':
      return t('automation.sentence.trigger.created')
    case 'issue.assigned':
      return t('automation.sentence.trigger.assigned')
    case 'subtasks.done':
      return t('automation.sentence.trigger.subtasksDone')
  }
}

const conditionTexts = (
  t: SentenceT,
  conditions: AutomationConditions,
  context: SentenceContext,
): string[] => {
  const parts: string[] = []
  if (conditions.typeIds !== undefined) {
    const names: string[] = conditions.typeIds.map((id: string): string =>
      quoted(t, context.types, id, 'missingType'),
    )
    parts.push(t('automation.sentence.condition.types', { types: listOf(t, names, 'or') }))
  }
  if (conditions.priorities !== undefined) {
    const names: string[] = conditions.priorities.map((priority: IssuePriority): string =>
      t(`tickets:priority.${priority}`).toLowerCase(),
    )
    parts.push(
      t('automation.sentence.condition.priorities', { priorities: listOf(t, names, 'or') }),
    )
  }
  if (conditions.label !== undefined) {
    parts.push(t('automation.sentence.condition.label', { label: conditions.label }))
  }
  if (conditions.categories !== undefined) {
    const names: string[] = conditions.categories.map((category: IssueStatusCategory): string =>
      t(`tickets:category.${category}`),
    )
    parts.push(
      t('automation.sentence.condition.categories', { categories: listOf(t, names, 'or') }),
    )
  }
  if (conditions.subtask !== undefined) {
    parts.push(t(`automation.sentence.condition.${conditions.subtask ? 'subtask' : 'notSubtask'}`))
  }
  if (conditions.unassigned === true) {
    parts.push(t('automation.sentence.condition.unassigned'))
  }

  return parts
}

const actionText = (t: SentenceT, action: AutomationAction, context: SentenceContext): string => {
  switch (action.type) {
    case 'assign':
      return action.to === 'user'
        ? t('automation.sentence.action.assignUser', { name: person(t, context, action.userId) })
        : t(`automation.sentence.action.assign.${action.to}`)
    case 'transition':
      return t('automation.sentence.action.transition', {
        status: quoted(t, context.statuses, action.statusId, 'missingStatus'),
      })
    case 'priority':
      return t('automation.sentence.action.priority', {
        priority: t(`tickets:priority.${action.priority}`).toLowerCase(),
      })
    case 'label.add':
      return t('automation.sentence.action.labelAdd', { label: action.label })
    case 'label.remove':
      return t('automation.sentence.action.labelRemove', { label: action.label })
    case 'due':
      return t('automation.sentence.action.due', { count: action.days })
    case 'comment':
      return t('automation.sentence.action.comment')
    case 'notify':
      return action.to === 'user'
        ? t('automation.sentence.action.notifyUser', { name: person(t, context, action.userId) })
        : t(`automation.sentence.action.notify.${action.to}`)
  }
}

/**
 * Phrase lisible d'une règle : « Quand <déclencheur>, si <conditions>, <actions>. ». Les conditions se lient
 * par « et », les actions aussi ; une référence disparue (statut, type, personne) est nommée comme telle.
 */
export const ruleSentence = (
  t: SentenceT,
  rule: Pick<AutomationRuleInput, 'trigger' | 'conditions' | 'actions'>,
  context: SentenceContext,
): string => {
  const conditions: string[] = conditionTexts(t, rule.conditions, context)
  const actions: string[] = rule.actions.map((action: AutomationAction): string =>
    actionText(t, action, context),
  )

  return t('automation.sentence.rule', {
    trigger: triggerText(t, rule.trigger, context),
    conditions:
      conditions.length === 0
        ? ''
        : t('automation.sentence.if', { conditions: listOf(t, conditions, 'and') }),
    actions: actions.length === 0 ? t('automation.sentence.nothing') : listOf(t, actions, 'and'),
  })
}
