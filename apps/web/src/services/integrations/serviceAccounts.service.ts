// -- Imports internes --
import {
  parseCreatedToken,
  parseGrantableRoles,
  parseServiceAccount,
  parseServiceAccountDetail,
  parseServiceAccountGrant,
  parseServiceAccountGrants,
  parseServiceAccounts,
  parseTokens,
} from '@/schemas/integrations/integrations.schemas'
import { apiClient } from '@/services/api/client'
import type {
  ApiToken,
  CreatedApiToken,
  DeleteServiceAccountInput,
  GrantableRole,
  NewGrantInput,
  NewServiceAccountInput,
  NewTokenInput,
  RemoveGrantInput,
  RevokeTokenInput,
  ServiceAccount,
  ServiceAccountDetail,
  ServiceAccountGrant,
  UpdateServiceAccountInput,
} from '@/types/integrations/serviceAccounts.types'

const BASE: string = '/admin/service-accounts'

const accountPath = (id: string): string => `${BASE}/${encodeURIComponent(id)}`

/** Comptes de service de l'instance. */
export const fetchServiceAccounts = async (): Promise<ServiceAccount[]> =>
  parseServiceAccounts(await apiClient.get<unknown>(BASE))

/** Un compte de service, avec les clés que ses accords lui donnent. */
export const fetchServiceAccount = async (id: string): Promise<ServiceAccountDetail> =>
  parseServiceAccountDetail(await apiClient.get<unknown>(accountPath(id)))

/** Rôles de projet et d'espace que l'appelant peut accorder à un compte de service. */
export const fetchGrantableRoles = async (): Promise<GrantableRole[]> =>
  parseGrantableRoles(await apiClient.get<unknown>(`${BASE}/grantable-roles`))

/** Crée un compte de service. */
export const createServiceAccount = async (
  input: NewServiceAccountInput,
): Promise<ServiceAccount> => parseServiceAccount(await apiClient.post<unknown>(BASE, input))

/** Renomme ou décrit un compte de service. */
export const updateServiceAccount = async ({
  id,
  change,
}: UpdateServiceAccountInput): Promise<ServiceAccount> =>
  parseServiceAccount(await apiClient.patch<unknown>(accountPath(id), change))

/** Désactive un compte : ses jetons cessent de servir aussitôt. */
export const deactivateServiceAccount = async (id: string): Promise<ServiceAccount> =>
  parseServiceAccount(await apiClient.post<unknown>(`${accountPath(id)}/deactivate`))

/** Réactive un compte désactivé. */
export const reactivateServiceAccount = async (id: string): Promise<ServiceAccount> =>
  parseServiceAccount(await apiClient.post<unknown>(`${accountPath(id)}/reactivate`))

/** Supprime un compte ; `force` révoque d'abord ses jetons actifs. */
export const deleteServiceAccount = async ({
  id,
  force,
}: DeleteServiceAccountInput): Promise<void> => {
  await apiClient.delete<void>(accountPath(id), { params: force ? { force: 'true' } : {} })
}

/** Accords d'un compte de service. */
export const fetchServiceAccountGrants = async (id: string): Promise<ServiceAccountGrant[]> =>
  parseServiceAccountGrants(await apiClient.get<unknown>(`${accountPath(id)}/grants`))

/** Accorde un rôle sur un projet ou un espace autonome. */
export const addServiceAccountGrant = async ({
  accountId,
  role,
  scope,
  targetId,
}: NewGrantInput): Promise<ServiceAccountGrant> =>
  parseServiceAccountGrant(
    await apiClient.post<unknown>(`${accountPath(accountId)}/grants`, {
      role,
      ...(scope === 'project' ? { projectId: targetId } : { spaceId: targetId }),
    }),
  )

/** Retire un accord. */
export const removeServiceAccountGrant = async ({
  accountId,
  bindingId,
}: RemoveGrantInput): Promise<void> => {
  await apiClient.delete<void>(`${accountPath(accountId)}/grants/${encodeURIComponent(bindingId)}`)
}

/** Jetons d'un compte : jamais leur valeur. */
export const fetchTokens = async (id: string): Promise<ApiToken[]> =>
  parseTokens(await apiClient.get<unknown>(`${accountPath(id)}/tokens`))

/** Crée un jeton : la réponse porte sa valeur complète, servie cette seule fois. */
export const createToken = async ({
  accountId,
  ...body
}: NewTokenInput): Promise<CreatedApiToken> =>
  parseCreatedToken(await apiClient.post<unknown>(`${accountPath(accountId)}/tokens`, body))

/** Révoque un jeton. */
export const revokeToken = async ({ accountId, tokenId }: RevokeTokenInput): Promise<void> => {
  await apiClient.delete<void>(`${accountPath(accountId)}/tokens/${encodeURIComponent(tokenId)}`)
}
