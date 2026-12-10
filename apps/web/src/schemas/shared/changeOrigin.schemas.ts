// -- Imports bibliothèques --
import { z } from 'zod'

/** Règle d'automatisation à l'origine d'un changement ou d'un commentaire. */
export const changeOriginSchema = z.object({
  kind: z.literal('rule'),
  rule: z.object({ id: z.string(), name: z.string() }),
})
