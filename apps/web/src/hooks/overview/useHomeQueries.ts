// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { fetchHome, fetchRecents } from '@/services/overview/home.service'
import { OVERVIEW_KEYS } from '@/services/overview/overviewKeys'
import type { Home, HomeRecent } from '@/types/overview/home.types'

/** Durée pendant laquelle l'accueil reste frais, en millisecondes. */
const HOME_STALE_MS: number = 30_000

/** L'accueil de la personne connectée. */
export const useHomeQuery = (): UseQueryResult<Home, Error> =>
  useQuery<Home, Error>({
    queryKey: OVERVIEW_KEYS.home,
    queryFn: fetchHome,
    staleTime: HOME_STALE_MS,
    // Revenir sur l'accueil le relit toujours : ce qu'on vient d'ouvrir ou de faire doit y figurer.
    refetchOnMount: 'always',
  })

/** Les consultations récentes, lues quand la palette s'ouvre. */
export const useRecentsQuery = (enabled: boolean): UseQueryResult<HomeRecent[], Error> =>
  useQuery<HomeRecent[], Error>({
    queryKey: OVERVIEW_KEYS.recents,
    queryFn: fetchRecents,
    enabled,
    staleTime: HOME_STALE_MS,
  })
