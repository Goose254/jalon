// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type { FieldName } from './issue-diff.js'
import type { IssueView } from './issue.types.js'

/** Vrai quand l'appelant peut modifier ce ticket : `issue.edit.any`, ou `issue.edit.own` sur un ticket dont il est le déclarant ou le responsable. */
export const mayEdit = (
  keys: ReadonlySet<PermissionKey>,
  userId: string,
  issue: { reporter: { id: string } | null; assignee: { id: string } | null },
): boolean =>
  keys.has('issue.edit.any') ||
  (keys.has('issue.edit.own') && (issue.reporter?.id === userId || issue.assignee?.id === userId))

/** Vrai quand l'appelant peut désigner ce responsable : `issue.assign`, ou lui-même sur un ticket qu'il peut modifier. */
export const mayAssign = (
  keys: ReadonlySet<PermissionKey>,
  userId: string,
  assigneeId: string | null,
  editable: boolean,
): boolean => keys.has('issue.assign') || (assigneeId === userId && editable)

/**
 * Vrai quand l'appelant a le droit de changer chacun de ces champs : le responsable relève de l'assignation, le sprint
 * de la gestion des sprints, tous les autres de la modification du ticket.
 */
export const mayChange = (
  keys: ReadonlySet<PermissionKey>,
  userId: string,
  issue: Pick<IssueView, 'reporter' | 'assignee'>,
  fields: readonly FieldName[],
  assigneeId: string | null | undefined,
): boolean => {
  const editable = mayEdit(keys, userId, issue)
  if (fields.some((field) => field !== 'assignee' && field !== 'sprint') && !editable) {
    return false
  }
  if (fields.includes('sprint') && !keys.has('sprint.manage')) {
    return false
  }

  return !fields.includes('assignee') || mayAssign(keys, userId, assigneeId ?? null, editable)
}
