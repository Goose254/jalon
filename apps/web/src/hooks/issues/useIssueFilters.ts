// -- Imports bibliothèques --
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

// -- Imports internes --
import type { IssueFiltersState } from '@/hooks/issues/types'
import type { IssueFilters } from '@/types/issues/issues.types'
import {
  filtersFromSearch,
  hasFilters,
  patchFilters,
  withDefaults,
  writeFilters,
} from '@/utils/issueFilters.utils'

/**
 * Filtres et tri d'une liste, portés par l'adresse (`?status=...&priority=...&sort=updated`) : une liste se
 * partage et survit à un rechargement. Chaque changement remplace l'entrée d'historique plutôt que d'en ajouter
 * une. `defaults` donne les valeurs de départ que l'adresse peut remplacer.
 *
 * Les contrôles lisent une copie locale de l'adresse, mise à jour à l'instant du changement : le routeur
 * applique la nouvelle adresse en différé, et une case à cocher qui attendrait son rendu clignoterait.
 */
export const useIssueFilters = (
  defaults: (params: URLSearchParams) => IssueFilters = (): IssueFilters => ({}),
): IssueFiltersState => {
  const [search, setSearch] = useSearchParams()
  const [local, setLocal] = useState<URLSearchParams>(search)
  const [seen, setSeen] = useState<URLSearchParams>(search)
  // Dernière adresse écrite : deux changements avant le rendu suivant partent chacun de l'adresse à jour.
  const latest = useRef<URLSearchParams>(search)
  useEffect((): void => {
    latest.current = local
  }, [local])

  // Une adresse qui change de l'extérieur (lien ouvert, retour arrière) remplace la copie locale.
  if (search !== seen) {
    setSeen(search)
    setLocal(search)
  }

  const explicit: IssueFilters = filtersFromSearch(local)

  const write = (next: URLSearchParams, params: Record<string, string | null> = {}): void => {
    for (const [name, value] of Object.entries(params)) {
      if (value === null) {
        next.delete(name)
      } else {
        next.set(name, value)
      }
    }
    latest.current = next
    setLocal(next)
    setSearch(next, { replace: true })
  }

  return {
    filters: withDefaults(defaults(local), explicit),
    explicit,
    params: local,
    active: hasFilters(explicit),
    patch: (change: Partial<IssueFilters>, params?: Record<string, string | null>): void =>
      write(
        writeFilters(latest.current, patchFilters(filtersFromSearch(latest.current), change)),
        params,
      ),
    replace: (filters: IssueFilters, params?: Record<string, string | null>): void =>
      write(writeFilters(latest.current, filters), params),
    clear: (): void => write(writeFilters(latest.current, {})),
  }
}
