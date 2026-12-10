// -- Imports internes --
import { blankAction, blankDraft } from '@/pages/projects/settings/automation/automation.draft'
import type { RuleDraft, RuleExample } from '@/pages/projects/settings/automation/automation.types'
import type { IssueStatus } from '@/types/workflow/workflow.types'

/**
 * Les exemples prêts à adapter. Fermer le parent vise le premier statut terminé du projet ; sans statut terminé,
 * l'action reste à choisir.
 */
export const ruleExamples = (
  names: Record<RuleExample['key'], string>,
  statuses: readonly Pick<IssueStatus, 'id' | 'category'>[],
): RuleExample[] => {
  const done: string =
    statuses.find(
      (status: Pick<IssueStatus, 'id' | 'category'>): boolean => status.category === 'done',
    )?.id ?? ''
  const blank: RuleDraft = blankDraft()

  return [
    {
      key: 'closeParent',
      draft: {
        ...blank,
        name: names.closeParent,
        trigger: { ...blank.trigger, type: 'subtasks.done' },
        actions: [{ ...blankAction('transition'), statusId: done }],
      },
    },
    {
      key: 'assignLead',
      draft: {
        ...blank,
        name: names.assignLead,
        conditions: { ...blank.conditions, unassigned: true },
        actions: [{ ...blankAction('assign'), to: 'lead' }],
      },
    },
    {
      key: 'warnDue',
      draft: {
        ...blank,
        name: names.warnDue,
        trigger: { ...blank.trigger, type: 'issue.due', when: 'before', days: '2' },
        actions: [{ ...blankAction('notify'), to: 'lead' }],
      },
    },
  ]
}
