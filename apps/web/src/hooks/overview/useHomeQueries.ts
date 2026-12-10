// -- Imports bibliothèques --
import { DEFAULT_HOME_LAYOUT, type HomeLayout } from '@jalon/shared'
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'

// -- Imports internes --
import { fetchHome, fetchRecents, saveHomeLayout } from '@/services/overview/home.service'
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

/**
 * Enregistre la disposition de l'accueil (`null` : celle d'origine). Une fois enregistrée, l'accueil en cache la prend
 * aussitôt, puis il est relu pour servir les blocs ajoutés.
 */
export const useSaveHomeLayout = (): UseMutationResult<void, Error, HomeLayout | null> => {
  const client: QueryClient = useQueryClient()

  return useMutation<void, Error, HomeLayout | null>({
    mutationFn: saveHomeLayout,
    onSuccess: (_: void, layout: HomeLayout | null): void => {
      client.setQueryData<Home>(OVERVIEW_KEYS.home, (home: Home | undefined): Home | undefined =>
        home === undefined
          ? home
          : { ...home, layout: layout ?? DEFAULT_HOME_LAYOUT, customised: layout !== null },
      )
      void client.invalidateQueries({ queryKey: OVERVIEW_KEYS.home })
    },
  })
}
