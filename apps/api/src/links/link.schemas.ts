// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { LINK_TYPES } from './link.types.js'

/** Le type du lien et la clé du ticket visé ; le ticket de départ est celui du chemin. */
export const createLinkBody = z.strictObject({
  type: z.enum(LINK_TYPES),
  targetKey: z.string().min(1).max(30),
})

export type CreateLinkBody = z.infer<typeof createLinkBody>
