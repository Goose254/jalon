// -- Imports bibliothèques --
import { keysValidInScope } from '@jalon/shared'
import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type { UsePermissionsReturnValue } from '@/hooks/types'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState, AuthUser } from '@/types/auth/auth.types'

export const usePermissions = (): UsePermissionsReturnValue => {
  const user: AuthUser | null = useAuthStore((state: AuthState): AuthUser | null => state.user)

  const hasInstancePermission = (key: PermissionKey): boolean =>
    user?.instancePermissions.includes(key) ?? false

  const holdsEveryInstanceKey: boolean = keysValidInScope('instance').every(hasInstancePermission)

  return { hasInstancePermission, holdsEveryInstanceKey }
}
