// -- Imports internes --
import type { InvitationMutations } from '@/hooks/admin/types'
import { useAdminMutation } from '@/hooks/admin/useAdminMutation'
import {
  createInvitation,
  renewInvitation,
  revokeInvitation,
} from '@/services/admin/invitations.service'

/** Pose, renouvellement et révocation des invitations ; les liens émis restent hors du cache. */
export const useInvitationMutations = (): InvitationMutations => ({
  invite: useAdminMutation(createInvitation, { secret: true }),
  renew: useAdminMutation(renewInvitation, { secret: true }),
  revoke: useAdminMutation(revokeInvitation),
})
