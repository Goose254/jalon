// -- Imports internes --
import type { IssueEventData, IssueRef } from './domain-event.types.js'
import type { IssueView } from '../issues/issue.types.js'

export const toIssueRef = (issue: Pick<IssueView, 'id' | 'key' | 'number'>): IssueRef => ({
  id: issue.id,
  key: issue.key,
  number: issue.number,
})

/** Ce qu'un événement retient d'un ticket : ni description, ni champs personnalisés, ni adresse de courriel. */
export const toIssueEventData = (issue: IssueView): IssueEventData => ({
  ...toIssueRef(issue),
  title: issue.title,
  status: { id: issue.status.id, name: issue.status.name, category: issue.status.category },
  type: { id: issue.type.id, name: issue.type.name },
  priority: issue.priority,
  assignee:
    issue.assignee === null
      ? null
      : { id: issue.assignee.id, displayName: issue.assignee.displayName },
})
