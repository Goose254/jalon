// -- Imports internes --
import { parseGrantableRoles, parseMember, parseMembers } from '@/schemas/projects/projects.schemas'
import { apiClient } from '@/services/api/client'
import type { AddMemberInput, GrantableRole, ProjectMember } from '@/types/projects/projects.types'

const membersPath = (projectId: string): string =>
  `/projects/${encodeURIComponent(projectId)}/members`

/** Comptes et groupes qui détiennent un rôle sur le projet. */
export const fetchMembers = async (projectId: string): Promise<ProjectMember[]> =>
  parseMembers(await apiClient.get<unknown>(membersPath(projectId)))

/** Rôles de projet, avec ceux que la personne connectée peut accorder. */
export const fetchGrantableRoles = async (projectId: string): Promise<GrantableRole[]> =>
  parseGrantableRoles(
    await apiClient.get<unknown>(`/projects/${encodeURIComponent(projectId)}/roles`),
  )

export const addMember = async (projectId: string, input: AddMemberInput): Promise<ProjectMember> =>
  parseMember(await apiClient.post<unknown>(membersPath(projectId), input))

export const changeMemberRole = async (
  projectId: string,
  bindingId: string,
  role: string,
): Promise<ProjectMember> =>
  parseMember(
    await apiClient.patch<unknown>(`${membersPath(projectId)}/${encodeURIComponent(bindingId)}`, {
      role,
    }),
  )

export const removeMember = async (projectId: string, bindingId: string): Promise<void> => {
  await apiClient.delete<void>(`${membersPath(projectId)}/${encodeURIComponent(bindingId)}`)
}
