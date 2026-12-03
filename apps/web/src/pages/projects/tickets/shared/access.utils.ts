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
  const mayEdit: boolean = has('issue.edit.any') || (has('issue.edit.own') && involved)
  const archived: boolean = issue.archivedAt !== null
  // Un ticket archivé ne change plus avant d'être restauré : seule la suppression et la restauration restent.
  const edit: boolean = mayEdit && !archived

  return {
    edit,
    assign: (has('issue.assign') || mayEdit) && !archived,
    transition: has('issue.transition') && !archived,
    delete: has('issue.delete'),
    comment: has('issue.comment') && !archived,
    moderate: has('issue.comment.moderate') && !archived,
    attach: has('issue.attach') && !archived,
    removeAnyAttachment: has('issue.edit.any') && !archived,
    archive: has('issue.archive') && mayEdit && !archived && issue.status.category === 'done',
    restore: has('issue.archive') && mayEdit && archived,
  }
}
