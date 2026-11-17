// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { GrantMutations } from '@/hooks/admin/authz.types'
import { useAdminMutation } from '@/hooks/admin/useAdminMutation'
import { AUTHZ_KEYS } from '@/services/admin/authzKeys'
import { addGrant, fetchGrants, removeGrant } from '@/services/admin/grants.service'
import type { AccessBinding, GrantInput } from '@/types/admin/authz.types'

/** Accords de rôles d'instance. */
export const useGrantsQuery = (): UseQueryResult<AccessBinding[], Error> =>
  useQuery<AccessBinding[], Error>({ queryKey: AUTHZ_KEYS.grants, queryFn: fetchGrants })

/** Ajout et retrait d'un accord ; chacun attend la réponse du serveur. */
export const useGrantMutations = (): GrantMutations => ({
  add: useAdminMutation((input: GrantInput): Promise<AccessBinding> => addGrant(input)),
  remove: useAdminMutation((bindingId: string): Promise<void> => removeGrant(bindingId)),
})
