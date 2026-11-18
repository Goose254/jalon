// -- Imports internes --
import { parseReferences } from '@/schemas/spaces/spaces.schemas'
import { apiClient } from '@/services/api/client'
import type { ReferenceItem } from '@/types/spaces/spaces.types'

const pagePath = (id: string): string => `/pages/${encodeURIComponent(id)}`

/** Éléments que la page cite. */
export const fetchReferences = async (pageId: string): Promise<ReferenceItem[]> =>
  parseReferences(await apiClient.get<unknown>(`${pagePath(pageId)}/references`), 'items')

/** Pages et tickets lisibles qui citent la page. */
export const fetchMentionedIn = async (pageId: string): Promise<ReferenceItem[]> =>
  parseReferences(await apiClient.get<unknown>(`${pagePath(pageId)}/mentioned-in`), 'items')

/** Résout des pages par identifiant ; une page illisible ou inconnue est absente de la réponse. */
export const resolvePages = async (ids: readonly string[]): Promise<ReferenceItem[]> =>
  parseReferences(
    await apiClient.post<unknown>('/references/resolve', { ids: [...ids] }),
    'resolved',
  )
