// -- Imports bibliothèques --
import { documentSchema } from '@jalon/editor'
import { ISSUE_STATUS_CATEGORIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { changeOriginSchema } from '@/schemas/shared/changeOrigin.schemas'
import { userRefSchema } from '@/schemas/shared/userRef.schemas'
import type { UserRef } from '@/types/issues/issues.types'
import type {
  Attachment,
  Comment,
  CommentPage,
  EditedComment,
  IssueLink,
} from '@/types/issues/related.types'

const commentSchema = z.object({
  id: z.string(),
  author: userRefSchema.nullable(),
  origin: changeOriginSchema.optional(),
  body: documentSchema,
  createdAt: z.string(),
  editedAt: z.string().nullable(),
  guestVisible: z.boolean().default(false),
  byGuest: z.boolean().default(false),
})

const attachmentSchema = z.object({
  id: z.string(),
  fileName: z.string(),
  contentType: z.string(),
  size: z.number(),
  sha256: z.string(),
  uploader: userRefSchema.nullable(),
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

/** Lit la réponse à une modification de commentaire. */
export const parseEditedComment = (payload: unknown): EditedComment =>
  commentSchema
    .extend({ guestVisibilityReset: z.boolean().default(false) })
    .parse(payload) as EditedComment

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
export const parseWatchers = (payload: unknown): UserRef[] =>
  z.object({ watchers: z.array(userRefSchema) }).parse(payload).watchers
