// -- Imports bibliothèques --
import { useQuery } from '@tanstack/react-query'

// -- Imports internes --
import { useSpaceMembersQuery } from '@/hooks/spaces/useSpaceQueries'
import { fetchPeople } from '@/services/projects/members.service'
import { PROJECT_KEYS } from '@/services/projects/projectKeys'
import type { UserRef } from '@/types/issues/issues.types'
import type { ProjectMember } from '@/types/projects/projects.types'
import type { SpaceView } from '@/types/spaces/spaces.types'

/** Durée pendant laquelle la liste des personnes reste fraîche, en millisecondes. */
const PEOPLE_STALE_MS: number = 60_000

/**
 * Personnes que l'on peut mentionner dans l'espace : pour la base d'un projet, celles qui lisent le projet, par
 * un groupe comprise ; pour un espace autonome, les comptes actifs qui y détiennent un rôle.
 */
export const usePagePeople = (space: SpaceView): UserRef[] => {
  const projectId: string | null = space.projectId
  const people = useQuery<UserRef[], Error>({
    queryKey: PROJECT_KEYS.people(projectId ?? '', ''),
    queryFn: (): Promise<UserRef[]> => fetchPeople(projectId ?? '', ''),
    enabled: projectId !== null,
    staleTime: PEOPLE_STALE_MS,
  })
  const members = useSpaceMembersQuery(space.id, projectId === null)

  if (projectId !== null) {
    return people.data ?? []
  }

  return (members.data ?? [])
    .filter((member: ProjectMember): boolean => member.principalType === 'user' && member.active)
    .map((member: ProjectMember): UserRef => ({ id: member.principalId, displayName: member.name }))
}
