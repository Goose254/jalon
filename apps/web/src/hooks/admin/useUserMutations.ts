// -- Imports internes --
import type { UserMutations } from '@/hooks/admin/types'
import { useAdminMutation } from '@/hooks/admin/useAdminMutation'
import {
  createResetLink,
  deactivateUser,
  reactivateUser,
  revokeAllSessions,
  revokeSession,
  setInstanceAdmin,
} from '@/services/admin/users.service'
import type { ChangedUser, IssuedLink } from '@/types/admin/users.types'

/** Actions d'un administrateur sur un compte ; chacune attend la réponse du serveur. */
export const useUserMutations = (userId: string): UserMutations => ({
  setRole: useAdminMutation((isInstanceAdmin: boolean): Promise<ChangedUser> =>
    setInstanceAdmin(userId, isInstanceAdmin),
  ),
  deactivate: useAdminMutation((): Promise<ChangedUser> => deactivateUser(userId)),
  reactivate: useAdminMutation((): Promise<ChangedUser> => reactivateUser(userId)),
  resetLink: useAdminMutation((): Promise<IssuedLink> => createResetLink(userId), {
    secret: true,
  }),
  revokeAll: useAdminMutation((): Promise<void> => revokeAllSessions(userId)),
  revokeSession: useAdminMutation((ref: string): Promise<void> => revokeSession(userId, ref)),
})
