// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type { CustomField } from '@/types/fields/fields.types'

const optionSchema = z.object({
  id: z.string(),
  label: z.string(),
  position: z.number(),
  archived: z.boolean(),
})

const fieldSchema = z.object({
  id: z.string(),
  key: z.string(),
  name: z.string(),
  kind: z.enum(['text', 'long_text', 'number', 'date', 'select', 'multi_select']),
  required: z.boolean(),
  position: z.number(),
  typeIds: z.array(z.string()),
  archived: z.boolean(),
  options: z.array(optionSchema),
})

/** Longueurs maximales d'un nom de champ et d'un libellé d'option, les mêmes que côté serveur. */
export const FIELD_NAME_MAX: number = 60
export const OPTION_LABEL_MAX: number = 100

/** Nom de champ saisi : sans espaces autour, de 1 à 60 caractères. */
export const fieldNameSchema = z.string().trim().min(1).max(FIELD_NAME_MAX)

/** Libellé d'option saisi : sans espaces autour, de 1 à 100 caractères. */
export const optionLabelSchema = z.string().trim().min(1).max(OPTION_LABEL_MAX)

/** Lit un champ (création, réglages, archivage, actions sur ses options). */
export const parseField = (payload: unknown): CustomField => fieldSchema.parse(payload)

/** Lit GET /api/projects/:projectId/fields. */
export const parseFields = (payload: unknown): CustomField[] =>
  z.object({ fields: z.array(fieldSchema) }).parse(payload).fields
