// -- Imports internes --
import { parseGrantableRoles, parseMember, parseMembers } from '@/schemas/projects/projects.schemas'
import { parseAdminSpaces, parseSpace, parseSpaces } from '@/schemas/spaces/spaces.schemas'
import { apiClient } from '@/services/api/client'
import type { AddMemberInput, GrantableRole, ProjectMember } from '@/types/projects/projects.types'
import type {
  AdminSpace,
  CreateSpaceInput,
  SpaceStateFilter,
  SpaceView,
  UpdateSpaceInput,
} from '@/types/spaces/spaces.types'

const ARCHIVED_PARAM: Record<SpaceStateFilter, string> = {
  active: 'false',
  archived: 'true',
  all: 'all',
}

const spacePath = (id: string): string => `/spaces/${encodeURIComponent(id)}`

/** Espaces que la personne lit, actifs, archivés ou tous. */
export const fetchSpaces = async (state: SpaceStateFilter): Promise<SpaceView[]> =>
  parseSpaces(
    await apiClient.get<unknown>('/spaces', { params: { archived: ARCHIVED_PARAM[state] } }),
  )

export const createSpace = async (input: CreateSpaceInput): Promise<SpaceView> =>
  parseSpace(await apiClient.post<unknown>('/spaces', input))

export const updateSpace = async (id: string, input: UpdateSpaceInput): Promise<SpaceView> =>
  parseSpace(await apiClient.patch<unknown>(spacePath(id), input))

export const archiveSpace = async (id: string): Promise<SpaceView> =>
  parseSpace(await apiClient.post<unknown>(`${spacePath(id)}/archive`))

export const restoreSpace = async (id: string): Promise<SpaceView> =>
  parseSpace(await apiClient.post<unknown>(`${spacePath(id)}/restore`))

/** Comptes et groupes qui détiennent un rôle sur l'espace (ceux du projet pour une base de connaissances). */
export const fetchSpaceMembers = async (id: string): Promise<ProjectMember[]> =>
  parseMembers(await apiClient.get<unknown>(`${spacePath(id)}/members`))

/** Rôles d'espace, avec ceux que la personne connectée peut accorder. */
export const fetchSpaceRoles = async (id: string): Promise<GrantableRole[]> =>
  parseGrantableRoles(await apiClient.get<unknown>(`${spacePath(id)}/roles`))

export const addSpaceMember = async (id: string, input: AddMemberInput): Promise<ProjectMember> =>
  parseMember(await apiClient.post<unknown>(`${spacePath(id)}/members`, input))

export const changeSpaceMemberRole = async (
  id: string,
  bindingId: string,
  role: string,
): Promise<ProjectMember> =>
  parseMember(
    await apiClient.patch<unknown>(`${spacePath(id)}/members/${encodeURIComponent(bindingId)}`, {
      role,
    }),
  )

export const removeSpaceMember = async (id: string, bindingId: string): Promise<void> => {
  await apiClient.delete<void>(`${spacePath(id)}/members/${encodeURIComponent(bindingId)}`)
}

/** Espaces de l'instance pour son administrateur. */
export const fetchAdminSpaces = async (): Promise<AdminSpace[]> =>
  parseAdminSpaces(await apiClient.get<unknown>('/admin/spaces'))

/** L'administrateur s'accorde un rôle sur un espace autonome ; l'accord est journalisé. */
export const selfGrantSpaceRole = async (spaceId: string, role: string): Promise<void> => {
  await apiClient.post<unknown>(`/admin/spaces/${encodeURIComponent(spaceId)}/self-grant`, { role })
}
