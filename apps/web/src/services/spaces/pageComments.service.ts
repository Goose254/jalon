// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'

// -- Imports internes --
import { parsePageComment, parsePageCommentPage } from '@/schemas/spaces/spaces.schemas'
import { apiClient } from '@/services/api/client'
import type { PageComment, PageCommentPage } from '@/types/spaces/spaces.types'

const commentsPath = (pageId: string): string => `/pages/${encodeURIComponent(pageId)}/comments`

/** Nombre de commentaires demandés par page. */
export const PAGE_COMMENT_PAGE_SIZE: number = 30

export const fetchPageComments = async (
  pageId: string,
  cursor: string | null,
): Promise<PageCommentPage> =>
  parsePageCommentPage(
    await apiClient.get<unknown>(commentsPath(pageId), {
      params: { cursor, limit: PAGE_COMMENT_PAGE_SIZE },
    }),
  )

export const addPageComment = async (pageId: string, body: Document): Promise<PageComment> =>
  parsePageComment(await apiClient.post<unknown>(commentsPath(pageId), { body }))

export const editPageComment = async (
  pageId: string,
  commentId: string,
  body: Document,
): Promise<PageComment> =>
  parsePageComment(
    await apiClient.patch<unknown>(`${commentsPath(pageId)}/${encodeURIComponent(commentId)}`, {
      body,
    }),
  )

export const removePageComment = async (pageId: string, commentId: string): Promise<void> => {
  await apiClient.delete<void>(`${commentsPath(pageId)}/${encodeURIComponent(commentId)}`)
}

export const setCommentResolved = async (
  pageId: string,
  commentId: string,
  resolved: boolean,
): Promise<PageComment> =>
  parsePageComment(
    await apiClient.post<unknown>(
      `${commentsPath(pageId)}/${encodeURIComponent(commentId)}/${resolved ? 'resolve' : 'reopen'}`,
    ),
  )
