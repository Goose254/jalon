// -- Imports internes --
import { parseIssuedInvitation } from '@/schemas/admin/users.schemas'
import { apiClient } from '@/services/api/client'
import type { InviteInput, IssuedInvitation } from '@/types/admin/users.types'

/** Invite une personne : le lien n'est renvoyé qu'ici, il est à transmettre. */
export const createInvitation = async (input: InviteInput): Promise<IssuedInvitation> =>
  parseIssuedInvitation(
    await apiClient.post<unknown>('/admin/invitations', {
      email: input.email,
      grantsAdmin: input.grantsAdmin,
    }),
  )

/** Renouvelle une invitation ouverte : l'ancien lien cesse de fonctionner. */
export const renewInvitation = async (id: string): Promise<IssuedInvitation> =>
  parseIssuedInvitation(
    await apiClient.post<unknown>(`/admin/invitations/${encodeURIComponent(id)}/renew`),
  )

export const revokeInvitation = async (id: string): Promise<void> => {
  await apiClient.delete<void>(`/admin/invitations/${encodeURIComponent(id)}`)
}
