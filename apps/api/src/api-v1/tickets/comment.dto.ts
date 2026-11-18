// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type { AttachmentView } from '../../attachments/attachment.types.js'
import type { CommentView } from '../../comments/comment.types.js'
import { actorSchema, dateTime, documentJson, isoOrNull, toActor } from '../core/dto.js'
import { pageOf } from '../core/pagination.js'

export const commentSchema = z
  .object({
    id: z.uuid(),
    author: actorSchema.nullable(),
    body: documentJson,
    createdAt: dateTime,
    editedAt: dateTime.nullable(),
  })
  .meta({ id: 'Comment' })

export const commentPageSchema = pageOf(commentSchema, 'CommentPage')

export const toComment = (comment: CommentView): z.infer<typeof commentSchema> => ({
  id: comment.id,
  author: toActor(comment.author),
  body: comment.body as unknown as Record<string, unknown>,
  createdAt: comment.createdAt.toISOString(),
  editedAt: isoOrNull(comment.editedAt),
})

export const attachmentSchema = z
  .object({
    id: z.uuid(),
    fileName: z.string(),
    contentType: z.string(),
    size: z.number().int().describe('Size in bytes.'),
    sha256: z.string(),
    uploader: actorSchema.nullable(),
    createdAt: dateTime,
  })
  .meta({ id: 'Attachment' })

export const attachmentPageSchema = pageOf(attachmentSchema, 'AttachmentPage')

export const toAttachment = (attachment: AttachmentView): z.infer<typeof attachmentSchema> => ({
  id: attachment.id,
  fileName: attachment.fileName,
  contentType: attachment.contentType,
  size: attachment.size,
  sha256: attachment.sha256,
  uploader: toActor(attachment.uploader),
  createdAt: attachment.createdAt.toISOString(),
})
