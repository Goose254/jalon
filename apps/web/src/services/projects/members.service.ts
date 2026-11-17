// -- Imports internes --
import {
  parseGrantableRoles,
  parseMember,
  parseMembers,
  parsePeople,
} from '@/schemas/projects/projects.schemas'
import { apiClient } from '@/services/api/client'
import type { UserRef } from '@/types/issues/issues.types'
import type { AddMemberInput, GrantableRole, ProjectMember } from '@/types/projects/projects.types'

const membersPath = (projectId: string): string =>
  `/projects/${encodeURIComponent(projectId)}/members`

/** Comptes et groupes qui détiennent un rôle sur le projet. */
export const fetchMembers = async (projectId: string): Promise<ProjectMember[]> =>
  parseMembers(await apiClient.get<unknown>(membersPath(projectId)))

/**
 * Personnes que l'on peut désigner ou mentionner sur le projet, accès par un groupe compris : cinquante au plus,
 * filtrées par le texte donné (absent quand il est vide, l'API refuse un texte vide).
 */
export const fetchPeople = async (projectId: string, text: string): Promise<UserRef[]> =>
  parsePeople(
    await apiClient.get<unknown>(`/projects/${encodeURIComponent(projectId)}/people`, {
      params: { q: text.trim() === '' ? undefined : text.trim() },
    }),
  )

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
