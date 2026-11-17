// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type { TransitionView } from '../workflow/workflow.types.js'

/**
 * Vrai quand l'appelant peut emprunter la transition : `project.workflow.manage`, ou `issue.transition` et l'un des
 * rôles de la transition (tout détenteur de la clé quand la transition n'en cite aucun).
 */
export const mayTake = (
  transition: Pick<TransitionView, 'roleIds'>,
  keys: ReadonlySet<PermissionKey>,
  roleIds: ReadonlySet<string>,
): boolean =>
  keys.has('project.workflow.manage') ||
  (keys.has('issue.transition') &&
    (transition.roleIds.length === 0 || transition.roleIds.some((id) => roleIds.has(id))))
