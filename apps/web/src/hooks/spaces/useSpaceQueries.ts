// -- Imports bibliothèques --
import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { SPACE_KEYS } from '@/services/spaces/spaceKeys'
import {
  fetchAdminSpaces,
  fetchSpaceMembers,
  fetchSpaceRoles,
  fetchSpaces,
} from '@/services/spaces/spaces.service'
import type { GrantableRole, ProjectMember } from '@/types/projects/projects.types'
import type { AdminSpace, SpaceStateFilter, SpaceView } from '@/types/spaces/spaces.types'

/** Espaces lus ; la liste précédente reste affichée pendant qu'un filtre se recharge. */
export const useSpacesQuery = (state: SpaceStateFilter): UseQueryResult<SpaceView[], Error> =>
  useQuery<SpaceView[], Error>({
    queryKey: SPACE_KEYS.list(state),
    queryFn: (): Promise<SpaceView[]> => fetchSpaces(state),
    placeholderData: keepPreviousData,
  })

/** Résultat de la recherche d'un espace par sa clé */
export type SpaceByKey = {
  space: SpaceView | undefined
  isPending: boolean
  isError: boolean
  error: Error | null
  refetch: () => void
}

/**
 * Un espace d'après sa clé : l'API le sert par identifiant, la liste des espaces lisibles (archivés compris) le
 * retrouve. Un espace absent de la liste est un espace inconnu ou illisible, sans distinction.
 */
export const useSpaceByKey = (key: string): SpaceByKey => {
  const query = useQuery<SpaceView[], Error>({
    queryKey: SPACE_KEYS.list('all'),
    queryFn: (): Promise<SpaceView[]> => fetchSpaces('all'),
    enabled: key !== '',
    retry: false,
  })

  return {
    space: query.data?.find((space: SpaceView): boolean => space.key === key),
    isPending: query.isPending,
    isError: query.isError,
    error: query.error,
    refetch: (): void => void query.refetch(),
  }
}

/** Membres d'un espace (ceux du projet pour une base de connaissances). */
export const useSpaceMembersQuery = (
  spaceId: string,
  enabled: boolean = true,
): UseQueryResult<ProjectMember[], Error> =>
  useQuery<ProjectMember[], Error>({
    queryKey: SPACE_KEYS.members(spaceId),
    queryFn: (): Promise<ProjectMember[]> => fetchSpaceMembers(spaceId),
    enabled: enabled && spaceId !== '',
  })

/** Rôles d'espace proposables ; la route répond aux lecteurs, la liste n'est utile qu'à qui gère les membres. */
export const useSpaceRolesQuery = (
  spaceId: string,
  enabled: boolean,
): UseQueryResult<GrantableRole[], Error> =>
  useQuery<GrantableRole[], Error>({
    queryKey: SPACE_KEYS.roles(spaceId),
    queryFn: (): Promise<GrantableRole[]> => fetchSpaceRoles(spaceId),
    enabled: enabled && spaceId !== '',
  })

/** Espaces de l'instance vus par leur administrateur. */
export const useAdminSpacesQuery = (): UseQueryResult<AdminSpace[], Error> =>
  useQuery<AdminSpace[], Error>({ queryKey: SPACE_KEYS.adminList, queryFn: fetchAdminSpaces })
