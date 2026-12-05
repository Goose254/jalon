// -- Imports bibliothèques --
import { keepPreviousData, useQuery } from '@tanstack/react-query'

// -- Imports internes --
import type { ProjectPeople } from '@/hooks/issues/types'
import { fetchPeople } from '@/services/projects/members.service'
import { PROJECT_KEYS } from '@/services/projects/projectKeys'
import type { UserRef } from '@/types/issues/issues.types'

/** Durée pendant laquelle la liste des personnes reste fraîche, en millisecondes. */
const PEOPLE_STALE_MS: number = 60_000

/**
 * Personnes que l'on peut mentionner ou désigner : les comptes actifs qui lisent le projet, directement ou par
 * un groupe, par nom. Cinquante au plus : `text` restreint la liste à ceux dont le nom le contient. Pendant une
 * nouvelle recherche, la liste précédente reste servie et `searching` est vrai.
 */
export const useProjectPeople = (projectId: string, text: string = ''): ProjectPeople => {
  const query = useQuery<UserRef[], Error>({
    queryKey: PROJECT_KEYS.people(projectId, text),
    queryFn: (): Promise<UserRef[]> => fetchPeople(projectId, text),
    staleTime: PEOPLE_STALE_MS,
    placeholderData: keepPreviousData,
  })

  return {
    people: query.data ?? [],
    ready: query.data !== undefined,
    searching: query.isPending || query.isPlaceholderData,
    failed: query.isError,
  }
}
