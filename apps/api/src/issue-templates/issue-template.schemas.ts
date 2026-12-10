// -- Imports bibliothèques --
import { ISSUE_PRIORITIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import {
  TEMPLATE_NAME_MAX,
  TEMPLATE_SUMMARY_MAX,
  TEMPLATE_TITLE_PREFIX_MAX,
} from './issue-template.types.js'
import { issueDescription, issueLabels } from '../issues/issue.schemas.js'

const name = z.string().trim().min(1).max(TEMPLATE_NAME_MAX)
const summary = z.string().trim().max(TEMPLATE_SUMMARY_MAX)
/** Le préfixe garde ses espaces (« [Bug] ») ; un préfixe fait seulement d'espaces vaut aucun. */
const titlePrefix = z
  .string()
  .max(TEMPLATE_TITLE_PREFIX_MAX)
  .transform((prefix) => (prefix.trim() === '' ? '' : prefix.trimStart()))
const position = z.number().int().min(0).max(1000)

const fields = {
  name,
  summary,
  typeId: z.uuid(),
  titlePrefix,
  description: issueDescription.nullable(),
  priority: z.enum(ISSUE_PRIORITIES).nullable(),
  labels: issueLabels,
  isDefault: z.boolean(),
}

export const createTemplateBody = z
  .object({
    name: fields.name,
    typeId: fields.typeId,
    summary: fields.summary.optional(),
    titlePrefix: fields.titlePrefix.optional(),
    description: fields.description.optional(),
    priority: fields.priority.optional(),
    labels: fields.labels.optional(),
    isDefault: fields.isDefault.optional(),
  })
  .strict()

export const updateTemplateBody = z
  .object({ ...fields, position })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)

export const defaultBody = z.object({ isDefault: z.boolean() }).strict()

/** L'ordre complet : chaque identifiant une fois. */
export const templateOrderBody = z
  .object({ ids: z.array(z.uuid()).max(1000) })
  .strict()
  .refine((body) => new Set(body.ids).size === body.ids.length)

export type NewTemplate = z.infer<typeof createTemplateBody>
export type TemplateChange = z.infer<typeof updateTemplateBody>
