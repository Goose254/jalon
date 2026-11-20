// -- Imports internes --
import {
  parseArchivedPages,
  parsePage,
  parsePageChildren,
  parsePageListing,
  parsePageTree,
  parseRestrictions,
} from '@/schemas/spaces/spaces.schemas'
import { apiClient } from '@/services/api/client'
import type {
  ArchivedPage,
  CreatePageInput,
  ListingOrder,
  MovePageInput,
  PageChild,
  PageListing,
  PageRestrictions,
  PageTree,
  PageView,
  PrincipalRef,
  RestrictionKind,
  UpdatePageInput,
} from '@/types/spaces/spaces.types'

const spacePath = (id: string): string => `/spaces/${encodeURIComponent(id)}`
const pagePath = (id: string): string => `/pages/${encodeURIComponent(id)}`

/** Arbre complet d'un espace, à plat. */
export const fetchPageTree = async (spaceId: string): Promise<PageTree> =>
  parsePageTree(await apiClient.get<unknown>(`${spacePath(spaceId)}/pages`))

/** Pages de la racine d'un espace, avec l'indication qu'elles ont des enfants. */
export const fetchRootPages = async (spaceId: string): Promise<PageChild[]> =>
  parsePageChildren(await apiClient.get<unknown>(`${spacePath(spaceId)}/root-pages`))

/** Enfants directs d'une page. */
export const fetchPageChildren = async (pageId: string): Promise<PageChild[]> =>
  parsePageChildren(await apiClient.get<unknown>(`${pagePath(pageId)}/children`))

/** Pages archivées d'un espace, pour qui peut les restaurer. */
export const fetchArchivedPages = async (spaceId: string): Promise<ArchivedPage[]> =>
  parseArchivedPages(await apiClient.get<unknown>(`${spacePath(spaceId)}/pages/archived`))

export const fetchPage = async (pageId: string): Promise<PageView> =>
  parsePage(await apiClient.get<unknown>(pagePath(pageId)))

export const createPage = async (spaceId: string, input: CreatePageInput): Promise<PageView> =>
  parsePage(await apiClient.post<unknown>(`${spacePath(spaceId)}/pages`, input))

export const renamePage = async (pageId: string, title: string): Promise<PageView> =>
  updatePage(pageId, { title })

/** Titre, icône, couleur ou genre d'une page. */
export const updatePage = async (pageId: string, input: UpdatePageInput): Promise<PageView> =>
  parsePage(await apiClient.patch<unknown>(pagePath(pageId), input))

/** Contenu d'un dossier, en liste ; la racine de l'espace quand `pageId` est nul. */
export const fetchListing = async (
  spaceId: string,
  pageId: string | null,
  order: ListingOrder = { sort: 'manual', order: 'asc' },
): Promise<PageListing> =>
  parsePageListing(
    await apiClient.get<unknown>(
      pageId === null ? `${spacePath(spaceId)}/listing` : `${pagePath(pageId)}/listing`,
      { params: { sort: order.sort, order: order.order } },
    ),
  )

export const movePage = async (input: MovePageInput): Promise<void> => {
  await apiClient.post<unknown>(`${pagePath(input.pageId)}/move`, {
    parentId: input.parentId,
    ...(input.spaceId === undefined ? {} : { spaceId: input.spaceId }),
    ...input.placement,
    ...(input.releaseInherited === true ? { releaseInherited: true } : {}),
  })
}

/** Copie la page à côté de l'original ; renvoie la copie. */
export const duplicatePage = async (pageId: string): Promise<PageView> =>
  parsePage(await apiClient.post<unknown>(`${pagePath(pageId)}/duplicate`))

export const archivePage = async (pageId: string, withChildren: boolean): Promise<number> => {
  const answer: { archivedCount?: number } = await apiClient.post<{ archivedCount?: number }>(
    `${pagePath(pageId)}/archive`,
    { withChildren },
  )

  return answer.archivedCount ?? 1
}

export const restorePage = async (pageId: string): Promise<void> => {
  await apiClient.post<unknown>(`${pagePath(pageId)}/restore`)
}

export const fetchRestrictions = async (pageId: string): Promise<PageRestrictions> =>
  parseRestrictions(await apiClient.get<unknown>(`${pagePath(pageId)}/restrictions`))

export const setRestriction = async (
  pageId: string,
  kind: RestrictionKind,
  principals: readonly PrincipalRef[],
): Promise<void> => {
  await apiClient.put<unknown>(`${pagePath(pageId)}/restrictions/${kind}`, { principals })
}

export const liftRestriction = async (pageId: string, kind: RestrictionKind): Promise<void> => {
  await apiClient.delete<unknown>(`${pagePath(pageId)}/restrictions/${kind}`)
}

/** Adresse du téléchargement Markdown d'une page. */
export const pageExportUrl = (pageId: string): string => `/api${pagePath(pageId)}/export.md`
