// -- Imports internes --
import {
  parseGroup,
  parseGroupDetail,
  parseGroupMember,
  parseGroups,
} from '@/schemas/admin/authz.schemas'
import { apiClient } from '@/services/api/client'
import type { AdminGroup, GroupDetail, GroupMember } from '@/types/admin/authz.types'

const groupPath = (id: string): string => `/admin/groups/${encodeURIComponent(id)}`

export const fetchGroups = async (): Promise<AdminGroup[]> =>
  parseGroups(await apiClient.get<unknown>('/admin/groups'))

/** Un groupe, ses membres et les accords qu'il porte. */
export const fetchGroup = async (id: string): Promise<GroupDetail> =>
  parseGroupDetail(await apiClient.get<unknown>(groupPath(id)))

export const createGroup = async (name: string): Promise<AdminGroup> =>
  parseGroup(await apiClient.post<unknown>('/admin/groups', { name }))

export const renameGroup = async (id: string, name: string): Promise<AdminGroup> =>
  parseGroup(await apiClient.patch<unknown>(groupPath(id), { name }))

export const deleteGroup = async (id: string): Promise<void> => {
  await apiClient.delete<void>(groupPath(id))
}

export const addGroupMember = async (id: string, userId: string): Promise<GroupMember> =>
  parseGroupMember(await apiClient.post<unknown>(`${groupPath(id)}/members`, { userId }))

export const removeGroupMember = async (id: string, userId: string): Promise<void> => {
  await apiClient.delete<void>(`${groupPath(id)}/members/${encodeURIComponent(userId)}`)
}
