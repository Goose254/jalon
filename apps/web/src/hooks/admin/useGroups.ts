// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { GroupMemberVariables, GroupMutations } from '@/hooks/admin/authz.types'
import { useAdminMutation } from '@/hooks/admin/useAdminMutation'
import { AUTHZ_KEYS } from '@/services/admin/authzKeys'
import {
  addGroupMember,
  createGroup,
  deleteGroup,
  fetchGroup,
  fetchGroups,
  removeGroupMember,
  renameGroup,
} from '@/services/admin/groups.service'
import type { AdminGroup, GroupDetail, GroupMember } from '@/types/admin/authz.types'

export const useGroupsQuery = (): UseQueryResult<AdminGroup[], Error> =>
  useQuery<AdminGroup[], Error>({ queryKey: AUTHZ_KEYS.groups, queryFn: fetchGroups })

/** Détail d'un groupe ; sans identifiant, aucune requête. */
export const useGroupQuery = (id: string | null): UseQueryResult<GroupDetail, Error> =>
  useQuery<GroupDetail, Error>({
    queryKey: AUTHZ_KEYS.group(id ?? ''),
    queryFn: (): Promise<GroupDetail> => fetchGroup(id ?? ''),
    enabled: id !== null,
  })

/** Actions sur les groupes et leurs membres ; chacune attend la réponse du serveur. */
export const useGroupMutations = (): GroupMutations => ({
  create: useAdminMutation((name: string): Promise<AdminGroup> => createGroup(name)),
  rename: useAdminMutation(({ id, name }: { id: string; name: string }): Promise<AdminGroup> =>
    renameGroup(id, name),
  ),
  remove: useAdminMutation((id: string): Promise<void> => deleteGroup(id)),
  addMember: useAdminMutation(({ groupId, userId }: GroupMemberVariables): Promise<GroupMember> =>
    addGroupMember(groupId, userId),
  ),
  removeMember: useAdminMutation(({ groupId, userId }: GroupMemberVariables): Promise<void> =>
    removeGroupMember(groupId, userId),
  ),
})
