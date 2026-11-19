// -- Imports bibliothèques --
import { useCallback, useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'

// -- Imports internes --
import { resolvePages } from '@/services/spaces/references.service'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState } from '@/types/auth/auth.types'
import type { ReferenceItem } from '@/types/spaces/spaces.types'

/** Nombre de pages récentes gardées. */
export const RECENTS_MAX: number = 8

const EVENT: string = 'jalon:recent-pages'
const storageKey = (userId: string): string => `jalon.docs.recent.${userId}`

/** Les identifiants gardés, du plus récent au plus ancien ; un stockage absent ou illisible donne une liste vide. */
const readIds = (userId: string): string[] => {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(storageKey(userId)) ?? '[]')

    return Array.isArray(parsed)
      ? parsed.filter((id: unknown): id is string => typeof id === 'string').slice(0, RECENTS_MAX)
      : []
  } catch {
    return []
  }
}

/** Range une page en tête des récentes. Seuls des identifiants sont gardés, jamais un titre. */
export const recordRecentPage = (userId: string, pageId: string): void => {
  try {
    const ids: string[] = [
      pageId,
      ...readIds(userId).filter((id: string): boolean => id !== pageId),
    ]
    window.localStorage.setItem(storageKey(userId), JSON.stringify(ids.slice(0, RECENTS_MAX)))
    window.dispatchEvent(new Event(EVENT))
  } catch {
    // Un stockage refusé ne gêne que la liste des récentes.
  }
}

/**
 * Pages récentes de la personne, dans l'ordre d'ouverture. Les identifiants viennent du navigateur ; titres et icônes
 * passent par la résolution du serveur, si bien qu'une page devenue illisible n'apparaît plus, sans trace de son titre.
 */
export const useRecentPages = (): ReferenceItem[] => {
  const userId: string = useAuthStore((state: AuthState): string => state.user?.id ?? 'anonymous')
  const [ids, setIds] = useState<string[]>((): string[] => readIds(userId))
  const refresh = useCallback((): void => setIds(readIds(userId)), [userId])

  useEffect((): (() => void) => {
    window.addEventListener(EVENT, refresh)

    return (): void => window.removeEventListener(EVENT, refresh)
  }, [refresh])

  const query = useQuery<ReferenceItem[], Error>({
    queryKey: ['pages', 'recents', ids.join(',')],
    queryFn: (): Promise<ReferenceItem[]> => resolvePages(ids),
    enabled: ids.length > 0,
  })
  const resolved: ReferenceItem[] = query.data ?? []

  return ids
    .map((id: string): ReferenceItem | undefined =>
      resolved.find((item: ReferenceItem): boolean => item.id === id),
    )
    .filter((item: ReferenceItem | undefined): item is ReferenceItem => item !== undefined)
}
