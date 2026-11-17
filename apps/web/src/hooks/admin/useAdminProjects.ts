// -- Imports bibliothèques --
import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { SelfGrantVariables } from '@/hooks/admin/authz.types'
import { useAdminMutation } from '@/hooks/admin/useAdminMutation'
import { fetchAdminProjects, selfGrantProjectRole } from '@/services/admin/adminProjects.service'
import { AUTHZ_KEYS } from '@/services/admin/authzKeys'
import type { AccessBinding, AdminProject } from '@/types/admin/authz.types'

/** Projets de l'instance vus par leur administrateur. */
export const useAdminProjectsQuery = (): UseQueryResult<AdminProject[], Error> =>
  useQuery<AdminProject[], Error>({ queryKey: AUTHZ_KEYS.projects, queryFn: fetchAdminProjects })

/** Accord qu'un administrateur se donne sur un projet : attend le serveur, sans mise à jour optimiste. */
export const useSelfGrant = (): UseMutationResult<AccessBinding, Error, SelfGrantVariables> =>
  useAdminMutation(({ projectId, role }: SelfGrantVariables): Promise<AccessBinding> =>
    selfGrantProjectRole(projectId, role),
  )
