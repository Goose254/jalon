// -- Imports internes --
import { parseBinding, parseBindings } from '@/schemas/admin/authz.schemas'
import { apiClient } from '@/services/api/client'
import type { AccessBinding, GrantInput } from '@/types/admin/authz.types'

/** Accords de rôles d'instance, aux comptes comme aux groupes. */
export const fetchGrants = async (): Promise<AccessBinding[]> =>
  parseBindings(await apiClient.get<unknown>('/admin/grants'))

export const addGrant = async (input: GrantInput): Promise<AccessBinding> =>
  parseBinding(await apiClient.post<unknown>('/admin/grants', input))

export const removeGrant = async (bindingId: string): Promise<void> => {
  await apiClient.delete<void>(`/admin/grants/${encodeURIComponent(bindingId)}`)
}
