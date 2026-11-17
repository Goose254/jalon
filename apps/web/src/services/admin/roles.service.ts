// -- Imports internes --
import { parsePermissionAreas, parseRole, parseRoles } from '@/schemas/admin/authz.schemas'
import { apiClient } from '@/services/api/client'
import type { AdminRole, NewRoleInput, PermissionArea, RoleChange } from '@/types/admin/authz.types'

const rolePath = (id: string): string => `/admin/roles/${encodeURIComponent(id)}`

/** Tous les rôles, avec leurs clés et le nombre d'accords qui les emploient. */
export const fetchRoles = async (): Promise<AdminRole[]> =>
  parseRoles(await apiClient.get<unknown>('/admin/roles'))

/** Catalogue des clés par domaine, pour l'éditeur de rôle. */
export const fetchPermissionAreas = async (): Promise<PermissionArea[]> =>
  parsePermissionAreas(await apiClient.get<unknown>('/admin/permissions'))

export const createRole = async (input: NewRoleInput): Promise<AdminRole> =>
  parseRole(await apiClient.post<unknown>('/admin/roles', input))

export const updateRole = async (id: string, change: RoleChange): Promise<AdminRole> =>
  parseRole(await apiClient.patch<unknown>(rolePath(id), change))

export const deleteRole = async (id: string): Promise<void> => {
  await apiClient.delete<void>(rolePath(id))
}
