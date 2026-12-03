// -- Imports internes --
import {
  parseAdminUser,
  parseChangedUser,
  parseIssuedLink,
  parseUserDetail,
  parseUsersResponse,
} from '@/schemas/admin/users.schemas'
import { apiClient } from '@/services/api/client'
import type {
  AdminUser,
  ChangedUser,
  IssuedLink,
  UserDetail,
  UserFilters,
  UserProfileChange,
  UsersResponse,
} from '@/types/admin/users.types'

const usersPath = (id: string): string => `/admin/users/${encodeURIComponent(id)}`

/** Liste des comptes, filtrée par statut et par recherche libre. */
export const fetchUsers = async (filters: UserFilters): Promise<UsersResponse> =>
  parseUsersResponse(
    await apiClient.get<unknown>('/admin/users', {
      params: { status: filters.status, q: filters.q },
    }),
  )

/** Détail d'un compte : faits, facteurs et sessions ouvertes. */
export const fetchUserDetail = async (id: string): Promise<UserDetail> =>
  parseUserDetail(await apiClient.get<unknown>(usersPath(id)))

const changeUser = async (
  path: string,
  method: 'post' | 'patch',
  body?: unknown,
): Promise<ChangedUser> =>
  parseChangedUser(
    method === 'post'
      ? await apiClient.post<unknown>(path, body)
      : await apiClient.patch<unknown>(path, body),
  )

export const deactivateUser = (id: string): Promise<ChangedUser> =>
  changeUser(`${usersPath(id)}/deactivate`, 'post')

export const reactivateUser = (id: string): Promise<ChangedUser> =>
  changeUser(`${usersPath(id)}/reactivate`, 'post')

export const setInstanceAdmin = (id: string, isInstanceAdmin: boolean): Promise<ChangedUser> =>
  changeUser(usersPath(id), 'patch', { isInstanceAdmin })

/** Lien de réinitialisation : secret, à n'afficher qu'une fois. */
export const createResetLink = async (id: string): Promise<IssuedLink> =>
  parseIssuedLink(await apiClient.post<unknown>(`${usersPath(id)}/reset-link`))

/** Révoque toutes les sessions d'un compte. */
export const revokeAllSessions = async (id: string): Promise<void> => {
  await apiClient.post<unknown>(`${usersPath(id)}/sessions/revoke-all`)
}

export const revokeSession = async (id: string, ref: string): Promise<void> => {
  await apiClient.delete<void>(`${usersPath(id)}/sessions/${encodeURIComponent(ref)}`)
}

/** Change prénom, nom, intitulé ou adresse ; le serveur recompose le nom affiché et rend le compte à jour. */
export const changeUserProfile = async (
  id: string,
  change: UserProfileChange,
): Promise<AdminUser> =>
  parseAdminUser(await apiClient.patch<unknown>(`${usersPath(id)}/profile`, change))
