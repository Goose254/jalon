// -- Imports bibliothèques --
import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { fetchGrantableRoles, fetchMembers } from '@/services/projects/members.service'
import { PROJECT_KEYS } from '@/services/projects/projectKeys'
import { fetchProject, fetchProjects } from '@/services/projects/projects.service'
import type {
  GrantableRole,
  Project,
  ProjectMember,
  ProjectStateFilter,
} from '@/types/projects/projects.types'

/** Liste des projets lus ; la liste précédente reste affichée pendant qu'un filtre se recharge. */
export const useProjectsQuery = (state: ProjectStateFilter): UseQueryResult<Project[], Error> =>
  useQuery<Project[], Error>({
    queryKey: PROJECT_KEYS.list(state),
    queryFn: (): Promise<Project[]> => fetchProjects(state),
    placeholderData: keepPreviousData,
  })

/** Un projet, sans nouvelle tentative sur un refus : un 404 est une réponse, pas une panne ; sans identifiant, rien n'est demandé. */
export const useProjectQuery = (id: string): UseQueryResult<Project, Error> =>
  useQuery<Project, Error>({
    queryKey: PROJECT_KEYS.detail(id),
    queryFn: (): Promise<Project> => fetchProject(id),
    enabled: id !== '',
    retry: false,
  })

/** Membres d'un projet. */
export const useMembersQuery = (id: string): UseQueryResult<ProjectMember[], Error> =>
  useQuery<ProjectMember[], Error>({
    queryKey: PROJECT_KEYS.members(id),
    queryFn: (): Promise<ProjectMember[]> => fetchMembers(id),
  })

/** Rôles proposables ; la route exige la gestion des membres, la requête n'a lieu qu'avec elle. */
export const useGrantableRolesQuery = (
  id: string,
  enabled: boolean,
): UseQueryResult<GrantableRole[], Error> =>
  useQuery<GrantableRole[], Error>({
    queryKey: PROJECT_KEYS.roles(id),
    queryFn: (): Promise<GrantableRole[]> => fetchGrantableRoles(id),
    enabled,
  })
