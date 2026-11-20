// -- Imports bibliothèques --
import {
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseQueryResult,
} from '@tanstack/react-query'

// -- Imports internes --
import { fetchPageAttachments } from '@/services/spaces/pageAttachments.service'
import { fetchPageComments } from '@/services/spaces/pageComments.service'
import { fetchFavourites, fetchRelations } from '@/services/spaces/pageLinks.service'
import {
  fetchArchivedPages,
  fetchListing,
  fetchPage,
  fetchPageTree,
  fetchRestrictions,
} from '@/services/spaces/pages.service'
import {
  fetchMentionedIn,
  fetchReferences,
  resolvePages,
} from '@/services/spaces/references.service'
import { PAGE_KEYS, SPACE_KEYS } from '@/services/spaces/spaceKeys'
import { fetchVersion, fetchVersions } from '@/services/spaces/versions.service'
import type { Attachment } from '@/types/issues/related.types'
import type {
  ArchivedPage,
  PageCommentPage,
  ListingOrder,
  PageListing,
  PageRelation,
  PageRestrictions,
  PageTree,
  PageView,
  ReferenceItem,
  VersionDetail,
  VersionPage,
} from '@/types/spaces/spaces.types'

/** Arbre complet d'un espace ; sans identifiant, rien n'est demandé. */
export const usePageTreeQuery = (spaceId: string): UseQueryResult<PageTree, Error> =>
  useQuery<PageTree, Error>({
    queryKey: SPACE_KEYS.tree(spaceId),
    queryFn: (): Promise<PageTree> => fetchPageTree(spaceId),
    enabled: spaceId !== '',
    retry: false,
  })

/** Pages archivées d'un espace, pour qui peut les restaurer. */
export const useArchivedPagesQuery = (
  spaceId: string,
  enabled: boolean,
): UseQueryResult<ArchivedPage[], Error> =>
  useQuery<ArchivedPage[], Error>({
    queryKey: SPACE_KEYS.archived(spaceId),
    queryFn: (): Promise<ArchivedPage[]> => fetchArchivedPages(spaceId),
    enabled,
  })

/** Une page, sans nouvelle tentative sur un refus : un 404 est une réponse. */
export const usePageQuery = (pageId: string): UseQueryResult<PageView, Error> =>
  useQuery<PageView, Error>({
    queryKey: PAGE_KEYS.detail(pageId),
    queryFn: (): Promise<PageView> => fetchPage(pageId),
    enabled: pageId !== '',
    retry: false,
  })

/** Restrictions d'une page ; lues à l'ouverture de la boîte seulement. */
export const useRestrictionsQuery = (
  pageId: string,
  enabled: boolean,
): UseQueryResult<PageRestrictions, Error> =>
  useQuery<PageRestrictions, Error>({
    queryKey: PAGE_KEYS.restrictions(pageId),
    queryFn: (): Promise<PageRestrictions> => fetchRestrictions(pageId),
    enabled,
    retry: false,
    gcTime: 0,
  })

/** Versions d'une page, la plus récente d'abord, par pages. */
export const useVersionsQuery = (
  pageId: string,
): UseInfiniteQueryResult<InfiniteData<VersionPage, string | null>, Error> =>
  useInfiniteQuery<
    VersionPage,
    Error,
    InfiniteData<VersionPage, string | null>,
    readonly unknown[],
    string | null
  >({
    queryKey: PAGE_KEYS.versions(pageId),
    queryFn: ({ pageParam }: { pageParam: string | null }): Promise<VersionPage> =>
      fetchVersions(pageId, pageParam),
    initialPageParam: null,
    getNextPageParam: (last: VersionPage): string | null => last.nextCursor,
  })

/** Une version avec son contenu, lue quand on l'ouvre. */
export const useVersionQuery = (
  pageId: string,
  versionId: string | null,
): UseQueryResult<VersionDetail, Error> =>
  useQuery<VersionDetail, Error>({
    queryKey: PAGE_KEYS.version(pageId, versionId ?? ''),
    queryFn: (): Promise<VersionDetail> => fetchVersion(pageId, versionId ?? ''),
    enabled: versionId !== null,
    retry: false,
  })

/** Commentaires d'une page, du plus ancien au plus récent, par pages. */
export const usePageCommentsQuery = (
  pageId: string,
): UseInfiniteQueryResult<InfiniteData<PageCommentPage, string | null>, Error> =>
  useInfiniteQuery<
    PageCommentPage,
    Error,
    InfiniteData<PageCommentPage, string | null>,
    readonly unknown[],
    string | null
  >({
    queryKey: PAGE_KEYS.comments(pageId),
    queryFn: ({ pageParam }: { pageParam: string | null }): Promise<PageCommentPage> =>
      fetchPageComments(pageId, pageParam),
    initialPageParam: null,
    getNextPageParam: (last: PageCommentPage): string | null => last.nextCursor,
  })

/** Pièces jointes d'une page. */
export const usePageAttachmentsQuery = (pageId: string): UseQueryResult<Attachment[], Error> =>
  useQuery<Attachment[], Error>({
    queryKey: PAGE_KEYS.attachments(pageId),
    queryFn: (): Promise<Attachment[]> => fetchPageAttachments(pageId),
  })

/** Éléments que la page cite. */
export const useReferencesQuery = (pageId: string): UseQueryResult<ReferenceItem[], Error> =>
  useQuery<ReferenceItem[], Error>({
    queryKey: PAGE_KEYS.references(pageId),
    queryFn: (): Promise<ReferenceItem[]> => fetchReferences(pageId),
  })

/** Éléments lisibles qui citent la page. */
export const useMentionedInQuery = (pageId: string): UseQueryResult<ReferenceItem[], Error> =>
  useQuery<ReferenceItem[], Error>({
    queryKey: PAGE_KEYS.mentionedIn(pageId),
    queryFn: (): Promise<ReferenceItem[]> => fetchMentionedIn(pageId),
  })

/** Durée pendant laquelle la résolution d'une page citée reste fraîche, en millisecondes. */
const RESOLVE_STALE_MS: number = 60_000

/** Une page citée résolue ; nulle quand elle est inconnue ou illisible. */
export const useResolvedPageQuery = (pageId: string): UseQueryResult<ReferenceItem | null, Error> =>
  useQuery<ReferenceItem | null, Error>({
    queryKey: PAGE_KEYS.resolved(pageId),
    queryFn: async (): Promise<ReferenceItem | null> =>
      (await resolvePages([pageId])).find((item: ReferenceItem): boolean => item.id === pageId) ??
      null,
    staleTime: RESOLVE_STALE_MS,
    retry: false,
  })

/** Contenu d'un dossier (ou racine de l'espace quand `pageId` est nul), en liste. */
export const useListingQuery = (
  spaceId: string,
  pageId: string | null,
  order: ListingOrder = { sort: 'manual', order: 'asc' },
): UseQueryResult<PageListing, Error> =>
  useQuery<PageListing, Error>({
    queryKey: PAGE_KEYS.listing(spaceId, pageId, `${order.sort}:${order.order}`),
    queryFn: (): Promise<PageListing> => fetchListing(spaceId, pageId, order),
    retry: false,
  })

/** Liens explicites d'une page ; lus quand le panneau latéral est ouvert. */
export const useRelationsQuery = (
  pageId: string,
  enabled: boolean,
): UseQueryResult<PageRelation[], Error> =>
  useQuery<PageRelation[], Error>({
    queryKey: PAGE_KEYS.relations(pageId),
    queryFn: (): Promise<PageRelation[]> => fetchRelations(pageId),
    enabled,
  })

/** Favoris de la personne : une page devenue illisible n'y figure plus. */
export const useFavouritesQuery = (): UseQueryResult<ReferenceItem[], Error> =>
  useQuery<ReferenceItem[], Error>({
    queryKey: PAGE_KEYS.favourites,
    queryFn: fetchFavourites,
  })
