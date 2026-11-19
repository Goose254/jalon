// -- Imports internes --
import { parseReferences, parseRelation, parseRelations } from '@/schemas/spaces/spaces.schemas'
import { apiClient } from '@/services/api/client'
import type { PageRelation, ReferenceItem, RelationTarget } from '@/types/spaces/spaces.types'

const pagePath = (id: string): string => `/pages/${encodeURIComponent(id)}`

/** Liens explicites de la page dont l'autre bout est lisible. */
export const fetchRelations = async (pageId: string): Promise<PageRelation[]> =>
  parseRelations(await apiClient.get<unknown>(`${pagePath(pageId)}/relations`))

export const addRelation = async (
  pageId: string,
  target: RelationTarget,
  note: string,
): Promise<PageRelation> =>
  parseRelation(
    await apiClient.post<unknown>(`${pagePath(pageId)}/relations`, {
      target,
      ...(note === '' ? {} : { note }),
    }),
  )

export const removeRelation = async (pageId: string, relationId: string): Promise<void> => {
  await apiClient.delete<unknown>(`${pagePath(pageId)}/relations/${encodeURIComponent(relationId)}`)
}

/** Favoris de la personne que celle-ci lit encore. */
export const fetchFavourites = async (): Promise<ReferenceItem[]> =>
  parseReferences(await apiClient.get<unknown>('/page-favourites'), 'items')

export const setFavourite = async (pageId: string, starred: boolean): Promise<void> => {
  if (starred) {
    await apiClient.put<unknown>(`${pagePath(pageId)}/favourite`)
  } else {
    await apiClient.delete<unknown>(`${pagePath(pageId)}/favourite`)
  }
}
