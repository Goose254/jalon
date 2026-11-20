// -- Imports bibliothèques --
import type { InstanceInfo } from '@jalon/shared'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { fetchInstance, INSTANCE_QUERY_KEY } from '@/services/instance/instance.service'

/** Durée de validité de l'état de l'instance en cache, en millisecondes. */
const INSTANCE_STALE_MS: number = 60 * 1000

/** État public de l'instance ; la requête est partagée par tous ceux qui la lisent. */
export const useInstance = (): UseQueryResult<InstanceInfo, Error> =>
  useQuery<InstanceInfo, Error>({
    queryKey: INSTANCE_QUERY_KEY,
    queryFn: fetchInstance,
    retry: false,
    // Un échec n'est pas relancé à chaque montage : ce serait remettre la requête en attente, et les écrans en chargeur.
    retryOnMount: false,
    staleTime: INSTANCE_STALE_MS,
  })

/** Nom de l'instance, ou `fallback` tant qu'il est inconnu (chargement, instance non installée). */
export const useInstanceName = (fallback: string): string => {
  const instance: UseQueryResult<InstanceInfo, Error> = useInstance()

  return instance.data?.configured === true ? instance.data.name : fallback
}
