// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type { SelfAssignee } from '@/hooks/issues/types'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState, AuthUser } from '@/types/auth/auth.types'
import type { UserRef } from '@/types/issues/issues.types'

/** La personne connectée sous la forme d'une référence de compte. */
export const userRefOf = (user: AuthUser): UserRef => ({
  id: user.id,
  displayName: user.displayName,
  ...(user.avatar === undefined ? {} : { avatar: user.avatar }),
})

/**
 * La personne connectée quand le serveur l'accepterait comme responsable et qu'elle n'est pas déjà `currentId` ; nulle
 * sinon. Le serveur accepte tout compte actif qui lit le projet : les permissions qu'il sert pour le projet le disent,
 * sans dépendre de la page de personnes chargée.
 */
export const selfCandidate = (
  user: AuthUser | null,
  permissions: readonly PermissionKey[],
  currentId: string | null,
): UserRef | null => {
  if (user === null || user.id === currentId || !permissions.includes('project.read')) {
    return null
  }

  return userRefOf(user)
}

/** Raccourci « M'assigner » d'un choix de responsable : la personne connectée quand elle est désignable et pas déjà choisie. */
export const useSelfAssignee = (
  permissions: readonly PermissionKey[],
  currentId: string | null,
): SelfAssignee => {
  const user: AuthUser | null = useAuthStore((state: AuthState): AuthUser | null => state.user)

  return { person: selfCandidate(user, permissions, currentId) }
}
