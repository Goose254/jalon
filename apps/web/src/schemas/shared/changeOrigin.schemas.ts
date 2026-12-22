// -- Imports bibliothèques --
import { z } from 'zod'

/** Origine d'un changement ou d'un commentaire : une règle d'automatisation, une récurrence, ou un courriel reçu de son auteur. */
export const changeOriginSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('rule'),
    rule: z.object({ id: z.string(), name: z.string() }),
  }),
  z.object({ kind: z.literal('mail') }),
  z.object({
    kind: z.literal('recurrence'),
    recurrence: z.object({ id: z.string(), name: z.string() }),
  }),
])
