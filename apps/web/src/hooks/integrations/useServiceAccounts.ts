// -- Imports bibliothèques --
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type {
  GrantMutations,
  ServiceAccountMutations,
  TokenMutations,
} from '@/hooks/integrations/types'
import { INTEGRATION_KEYS } from '@/services/integrations/integrationKeys'
import {
  addServiceAccountGrant,
  createServiceAccount,
  createToken,
  deactivateServiceAccount,
  deleteServiceAccount,
  fetchGrantableRoles,
  fetchServiceAccount,
  fetchServiceAccountGrants,
  fetchServiceAccounts,
  fetchTokens,
  reactivateServiceAccount,
  removeServiceAccountGrant,
  revokeToken,
  updateServiceAccount,
} from '@/services/integrations/serviceAccounts.service'
import type {
  ApiToken,
  DeleteServiceAccountInput,
  GrantableRole,
  ServiceAccount,
  ServiceAccountDetail,
  ServiceAccountGrant,
} from '@/types/integrations/serviceAccounts.types'

const ROOT: readonly unknown[] = ['integrations', 'service-accounts']

/** Comptes de service de l'instance. */
export const useServiceAccountsQuery = (): UseQueryResult<ServiceAccount[], Error> =>
  useQuery<ServiceAccount[], Error>({
    queryKey: INTEGRATION_KEYS.accounts,
    queryFn: fetchServiceAccounts,
  })

/** Un compte de service, sans nouvelle tentative sur un refus : un 404 est une réponse. */
export const useServiceAccountQuery = (id: string): UseQueryResult<ServiceAccountDetail, Error> =>
  useQuery<ServiceAccountDetail, Error>({
    queryKey: INTEGRATION_KEYS.account(id),
    queryFn: (): Promise<ServiceAccountDetail> => fetchServiceAccount(id),
    retry: false,
  })

/** Rôles que l'appelant peut accorder : ceux dont il tient toutes les clés. */
export const useGrantableRolesQuery = (): UseQueryResult<GrantableRole[], Error> =>
  useQuery<GrantableRole[], Error>({
    queryKey: INTEGRATION_KEYS.grantableRoles,
    queryFn: fetchGrantableRoles,
  })

/** Accords d'un compte de service. */
export const useAccountGrantsQuery = (id: string): UseQueryResult<ServiceAccountGrant[], Error> =>
  useQuery<ServiceAccountGrant[], Error>({
    queryKey: INTEGRATION_KEYS.grants(id),
    queryFn: (): Promise<ServiceAccountGrant[]> => fetchServiceAccountGrants(id),
  })

/** Jetons d'un compte de service. */
export const useTokensQuery = (id: string): UseQueryResult<ApiToken[], Error> =>
  useQuery<ApiToken[], Error>({
    queryKey: INTEGRATION_KEYS.tokens(id),
    queryFn: (): Promise<ApiToken[]> => fetchTokens(id),
  })

/** Actions sur les comptes de service : aucune mise à jour optimiste, tout se recharge après la réponse. */
export const useServiceAccountMutations = (): ServiceAccountMutations => {
  const queryClient = useQueryClient()
  const settle = (): Promise<void> => queryClient.invalidateQueries({ queryKey: ROOT })

  return {
    create: useMutation({ mutationFn: createServiceAccount, onSettled: settle }),
    update: useMutation({ mutationFn: updateServiceAccount, onSettled: settle }),
    deactivate: useMutation({ mutationFn: deactivateServiceAccount, onSettled: settle }),
    reactivate: useMutation({ mutationFn: reactivateServiceAccount, onSettled: settle }),
    remove: useMutation({
      mutationFn: deleteServiceAccount,
      // Le compte supprimé ne se relit plus : sa relecture rendrait un 404 et démonterait l'écran avant la navigation.
      onSuccess: (_deleted: void, { id }: DeleteServiceAccountInput): void =>
        queryClient.removeQueries({ queryKey: INTEGRATION_KEYS.account(id) }),
      onSettled: settle,
    }),
  }
}

/** Actions sur les accords d'un compte. */
export const useGrantMutations = (): GrantMutations => {
  const queryClient = useQueryClient()
  const settle = (): Promise<void> => queryClient.invalidateQueries({ queryKey: ROOT })

  return {
    add: useMutation({ mutationFn: addServiceAccountGrant, onSettled: settle }),
    remove: useMutation({ mutationFn: removeServiceAccountGrant, onSettled: settle }),
  }
}

/** Actions sur les jetons. La création ne garde pas sa réponse (la valeur du jeton) en cache. */
export const useTokenMutations = (): TokenMutations => {
  const queryClient = useQueryClient()
  const settle = (): Promise<void> => queryClient.invalidateQueries({ queryKey: ROOT })

  return {
    create: useMutation({ mutationFn: createToken, onSettled: settle, gcTime: 0 }),
    revoke: useMutation({ mutationFn: revokeToken, onSettled: settle }),
  }
}
