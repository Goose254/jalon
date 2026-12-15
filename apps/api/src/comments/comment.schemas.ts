// -- Imports bibliothèques --
import { documentSchema, isEmptyDocument } from '@jalon/editor'
import { z } from 'zod'

// -- Imports internes --
import { ISSUE_PAGE_DEFAULT, ISSUE_PAGE_MAX } from '../issues/issue.schemas.js'

/** Un document riche valide et qui dit quelque chose. */
const body = documentSchema.refine((document) => !isEmptyDocument(document))

export const commentBody = z.strictObject({ body })

/** Création depuis l'interface : le corps, et le choix explicite de le rendre visible des invités du ticket. */
export const createCommentBody = z.strictObject({ body, guestVisible: z.boolean().optional() })

export const commentsQuery = z.object({
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(ISSUE_PAGE_MAX).default(ISSUE_PAGE_DEFAULT),
})

/** Nombre maximal de comptes différents mentionnés dans un commentaire. */
export const MENTIONS_MAX = 50
