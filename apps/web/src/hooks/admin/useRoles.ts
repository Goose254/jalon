// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { RoleMutations } from '@/hooks/admin/authz.types'
import { useAdminMutation } from '@/hooks/admin/useAdminMutation'
import { AUTHZ_KEYS } from '@/services/admin/authzKeys'
import {
  createRole,
  deleteRole,
  fetchPermissionAreas,
  fetchRoles,
  updateRole,
} from '@/services/admin/roles.service'
import type { AdminRole, NewRoleInput, PermissionArea, RoleChange } from '@/types/admin/authz.types'

/** Rôles de l'instance, tels que l'administration les sert. */
export const useRolesQuery = (): UseQueryResult<AdminRole[], Error> =>
  useQuery<AdminRole[], Error>({ queryKey: AUTHZ_KEYS.roles, queryFn: fetchRoles })

/** Catalogue des permissions ; il ne change qu'avec une version de l'application. */
export const usePermissionAreasQuery = (): UseQueryResult<PermissionArea[], Error> =>
  useQuery<PermissionArea[], Error>({
    queryKey: AUTHZ_KEYS.permissions,
    queryFn: fetchPermissionAreas,
    staleTime: Infinity,
  })

/** Actions sur les rôles ; chacune attend la réponse du serveur. */
export const useRoleMutations = (): RoleMutations => ({
  create: useAdminMutation((input: NewRoleInput): Promise<AdminRole> => createRole(input)),
  update: useAdminMutation(
    ({ id, change }: { id: string; change: RoleChange }): Promise<AdminRole> =>
      updateRole(id, change),
  ),
  remove: useAdminMutation((id: string): Promise<void> => deleteRole(id)),
})
