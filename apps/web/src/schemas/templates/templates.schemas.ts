// -- Imports bibliothèques --
import { documentSchema } from '@jalon/editor'
import { ISSUE_PRIORITIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { IssueTemplate } from '@/types/templates/templates.types'

/** Longueurs maximales et nombre de modèles par projet, les mêmes que côté serveur. */
export const TEMPLATE_NAME_MAX: number = 80
export const TEMPLATE_SUMMARY_MAX: number = 200
export const TEMPLATE_TITLE_PREFIX_MAX: number = 60
export const TEMPLATES_MAX: number = 50

const templateSchema = z.object({
  id: z.string(),
  name: z.string(),
  summary: z.string(),
  typeId: z.string(),
  titlePrefix: z.string(),
  description: documentSchema.nullable(),
  priority: z.enum(ISSUE_PRIORITIES).nullable(),
  labels: z.array(z.string()),
  isDefault: z.boolean(),
  position: z.number(),
})

/** Nom de modèle saisi : sans espaces autour, de 1 à 80 caractères. */
export const templateNameSchema = z.string().trim().min(1).max(TEMPLATE_NAME_MAX)

/** Lit un modèle (création, modification, défaut). */
export const parseTemplate = (payload: unknown): IssueTemplate => templateSchema.parse(payload)

/** Lit GET /api/projects/:projectId/issue-templates. */
export const parseTemplates = (payload: unknown): IssueTemplate[] =>
  z.object({ templates: z.array(templateSchema) }).parse(payload).templates
