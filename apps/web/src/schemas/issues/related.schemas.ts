// -- Imports bibliothèques --
import { documentSchema } from '@jalon/editor'
import { ISSUE_STATUS_CATEGORIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { avatarSchema } from '@/schemas/shared/avatar.schemas'
import type { Attachment, Comment, CommentPage, IssueLink } from '@/types/issues/related.types'

const userRef = z.object({
  id: z.string(),
  displayName: z.string(),
  kind: z.enum(['person', 'service_account']).optional(),
  avatar: avatarSchema.optional(),
})

const commentSchema = z.object({
  id: z.string(),
  author: userRef.nullable(),
  body: documentSchema,
  createdAt: z.string(),
  editedAt: z.string().nullable(),
})

const attachmentSchema = z.object({
  id: z.string(),
  fileName: z.string(),
  contentType: z.string(),
  size: z.number(),
  sha256: z.string(),
  uploader: userRef.nullable(),
  createdAt: z.string(),
})

const linkSchema = z.object({
  id: z.string(),
  type: z.enum(['blocks', 'relates', 'duplicates']),
  relation: z.enum([
    'blocks',
    'blocked_by',
    'relates',
    'duplicates',
    'duplicated_by',
    'clones',
    'cloned_by',
  ]),
  issue: z.discriminatedUnion('visible', [
    z.object({
      visible: z.literal(true),
      key: z.string(),
      title: z.string(),
      projectId: z.string(),
      number: z.number(),
      status: z.object({
        id: z.string(),
        name: z.string(),
        category: z.enum(ISSUE_STATUS_CATEGORIES),
      }),
    }),
    z.object({ visible: z.literal(false) }),
  ]),
  createdAt: z.string(),
})

/** Lit un commentaire. */
export const parseComment = (payload: unknown): Comment => commentSchema.parse(payload) as Comment

/** Lit GET /comments. */
export const parseCommentPage = (payload: unknown): CommentPage =>
  z
    .object({ comments: z.array(commentSchema), nextCursor: z.string().nullable() })
    .parse(payload) as CommentPage

/** Lit une pièce jointe (réponse d'un envoi). */
export const parseAttachment = (payload: unknown): Attachment => attachmentSchema.parse(payload)

/** Lit GET /attachments. */
export const parseAttachments = (payload: unknown): Attachment[] =>
  z.object({ attachments: z.array(attachmentSchema) }).parse(payload).attachments

/** Lit un lien. */
export const parseLink = (payload: unknown): IssueLink => linkSchema.parse(payload)

/** Lit GET /links. */
export const parseLinks = (payload: unknown): IssueLink[] =>
  z.object({ links: z.array(linkSchema) }).parse(payload).links

/** Lit GET /watchers. */
export const parseWatchers = (payload: unknown): { id: string; displayName: string }[] =>
  z.object({ watchers: z.array(userRef) }).parse(payload).watchers
