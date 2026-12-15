// -- Imports internes --
import type { Document } from '@jalon/editor'

import {
  parseAttachments,
  parseComment,
  parseCommentPage,
  parseEditedComment,
  parseLink,
  parseLinks,
} from '@/schemas/issues/related.schemas'
import { parseReferences } from '@/schemas/spaces/spaces.schemas'
import { apiClient } from '@/services/api/client'
import type {
  Attachment,
  Comment,
  CommentPage,
  CreateLinkInput,
  EditedComment,
  IssueLink,
} from '@/types/issues/related.types'
import type { ReferenceItem } from '@/types/spaces/spaces.types'

const base = (projectId: string, number: number): string =>
  `/projects/${encodeURIComponent(projectId)}/issues/${number}`

/** Adresse de téléchargement ou d'affichage d'une pièce jointe : même origine, le cookie de session suffit. */
export const attachmentContentUrl = (
  projectId: string,
  number: number,
  attachmentId: string,
): string =>
  `/api${base(projectId, number)}/attachments/${encodeURIComponent(attachmentId)}/content`

export const fetchComments = async (
  projectId: string,
  number: number,
  cursor: string | null,
): Promise<CommentPage> =>
  parseCommentPage(
    await apiClient.get<unknown>(`${base(projectId, number)}/comments`, {
      params: { cursor, limit: 100 },
    }),
  )

/** `guestVisible` rend le commentaire lisible par les invités du ticket ; absent, il reste interne. */
export const addComment = async (
  projectId: string,
  number: number,
  body: Document,
  guestVisible: boolean = false,
): Promise<Comment> =>
  parseComment(
    await apiClient.post<unknown>(`${base(projectId, number)}/comments`, {
      body,
      ...(guestVisible ? { guestVisible } : {}),
    }),
  )

export const editComment = async (
  projectId: string,
  number: number,
  commentId: string,
  body: Document,
): Promise<EditedComment> =>
  parseEditedComment(
    await apiClient.patch<unknown>(
      `${base(projectId, number)}/comments/${encodeURIComponent(commentId)}`,
      { body },
    ),
  )

export const deleteComment = async (
  projectId: string,
  number: number,
  commentId: string,
): Promise<void> => {
  await apiClient.delete<void>(
    `${base(projectId, number)}/comments/${encodeURIComponent(commentId)}`,
  )
}

export const fetchAttachments = async (projectId: string, number: number): Promise<Attachment[]> =>
  parseAttachments(await apiClient.get<unknown>(`${base(projectId, number)}/attachments`))

export const deleteAttachment = async (
  projectId: string,
  number: number,
  attachmentId: string,
): Promise<void> => {
  await apiClient.delete<void>(
    `${base(projectId, number)}/attachments/${encodeURIComponent(attachmentId)}`,
  )
}

export const fetchLinks = async (projectId: string, number: number): Promise<IssueLink[]> =>
  parseLinks(await apiClient.get<unknown>(`${base(projectId, number)}/links`))

export const addLink = async (
  projectId: string,
  number: number,
  input: CreateLinkInput,
): Promise<IssueLink> =>
  parseLink(await apiClient.post<unknown>(`${base(projectId, number)}/links`, input))

export const deleteLink = async (
  projectId: string,
  number: number,
  linkId: string,
): Promise<void> => {
  await apiClient.delete<void>(`${base(projectId, number)}/links/${encodeURIComponent(linkId)}`)
}

/** Observe le ticket (la personne connectée). */
export const watchIssue = async (projectId: string, number: number): Promise<void> => {
  await apiClient.post<unknown>(`${base(projectId, number)}/watchers`, {})
}

/** Cesse d'observer le ticket. */
export const unwatchIssue = async (
  projectId: string,
  number: number,
  userId: string,
): Promise<void> => {
  await apiClient.delete<void>(`${base(projectId, number)}/watchers/${encodeURIComponent(userId)}`)
}

/** Pages lisibles que le ticket cite dans sa description ou ses commentaires. */
export const fetchCitedPages = async (
  projectId: string,
  number: number,
): Promise<ReferenceItem[]> =>
  parseReferences(await apiClient.get<unknown>(`${base(projectId, number)}/references`), 'items')
