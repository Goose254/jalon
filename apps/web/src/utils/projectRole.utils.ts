// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

/** Niveau d'accès de la personne sur un projet, déduit de ses permissions. */
export type ProjectAccessLevel = 'admin' | 'lead' | 'member' | 'viewer'

/**
 * Niveau d'accès en mots simples : la liste ne reçoit que les permissions, pas le nom du rôle. La gestion
 * des réglages, des membres ou de l'archivage fait un administrateur, le pilotage des sprints un chef de
 * projet, la création de tickets un membre ; le reste est de la lecture.
 */
export const accessLevelOf = (permissions: readonly PermissionKey[]): ProjectAccessLevel => {
  const has = (key: PermissionKey): boolean => permissions.includes(key)

  if (has('project.settings.manage') || has('project.members.manage') || has('project.archive')) {
    return 'admin'
  }
  if (has('sprint.manage')) {
    return 'lead'
  }

  return has('issue.create') || has('issue.edit.own') || has('page.edit') ? 'member' : 'viewer'
}
