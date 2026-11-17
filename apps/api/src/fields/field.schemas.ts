// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { FIELD_KINDS, FIELD_NAME_MAX, OPTION_LABEL_MAX } from './fields.types.js'

const name = z.string().trim().min(1).max(FIELD_NAME_MAX)
const label = z.string().trim().min(1).max(OPTION_LABEL_MAX)
const position = z.number().int().min(0).max(1000)
const typeIds = z
  .array(z.uuid())
  .max(100)
  .transform((ids) => [...new Set(ids)])

const nonEmpty = (body: object): boolean => Object.keys(body).length > 0

export const createFieldBody = z
  .object({
    name,
    kind: z.enum(FIELD_KINDS),
    required: z.boolean().optional(),
    typeIds: typeIds.optional(),
  })
  .strict()

/** Le genre et la clé ne changent jamais : le corps ne les accepte pas. */
export const updateFieldBody = z
  .object({ name, required: z.boolean(), typeIds, position })
  .partial()
  .strict()
  .refine(nonEmpty)

/** L'ordre complet : chaque identifiant une fois. */
export const orderBody = z
  .object({ ids: z.array(z.uuid()).max(1000) })
  .strict()
  .refine((body) => new Set(body.ids).size === body.ids.length)

export const createOptionBody = z.object({ label }).strict()

export const updateOptionBody = z.object({ label, position }).partial().strict().refine(nonEmpty)

export type NewField = z.infer<typeof createFieldBody>
export type FieldChange = z.infer<typeof updateFieldBody>
export type OptionChange = z.infer<typeof updateOptionBody>
