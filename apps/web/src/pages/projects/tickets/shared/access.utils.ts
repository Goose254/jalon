// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type { IssueAccess } from '@/pages/projects/tickets/shared/shared.types'
import type { Issue } from '@/types/issues/issues.types'

/**
 * Ce que la personne connectée peut tenter sur un ticket d'après ses permissions de projet. L'interface ne
 * fait que montrer ou cacher : le serveur décide, et ses refus s'affichent.
 */
export const issueAccess = (
  permissions: readonly PermissionKey[],
  issue: Issue,
  userId: string,
): IssueAccess => {
  const has = (key: PermissionKey): boolean => permissions.includes(key)
  const involved: boolean = issue.reporter?.id === userId || issue.assignee?.id === userId
  const edit: boolean = has('issue.edit.any') || (has('issue.edit.own') && involved)

  return {
    edit,
    assign: has('issue.assign') || edit,
    transition: has('issue.transition'),
    delete: has('issue.delete'),
    comment: has('issue.comment'),
    moderate: has('issue.comment.moderate'),
    attach: has('issue.attach'),
    removeAnyAttachment: has('issue.edit.any'),
  }
}
