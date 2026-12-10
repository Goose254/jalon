// -- Imports bibliothèques --
import type { AutomationConditions } from '@jalon/shared'

// -- Imports internes --
import type { IssueView } from '../issues/issue.types.js'

type Subject = Pick<IssueView, 'type' | 'priority' | 'labels' | 'status' | 'assignee'>

/** Vrai quand le ticket remplit toutes les conditions de la règle ; une condition absente ne filtre rien. */
export const conditionsHold = (conditions: AutomationConditions, issue: Subject): boolean =>
  (conditions.typeIds === undefined || conditions.typeIds.includes(issue.type.id)) &&
  (conditions.priorities === undefined || conditions.priorities.includes(issue.priority)) &&
  (conditions.label === undefined ||
    issue.labels.some((name) => name.toLowerCase() === conditions.label?.toLowerCase())) &&
  (conditions.categories === undefined || conditions.categories.includes(issue.status.category)) &&
  (conditions.subtask === undefined || conditions.subtask === issue.type.isSubtask) &&
  (conditions.unassigned === undefined || issue.assignee === null)
