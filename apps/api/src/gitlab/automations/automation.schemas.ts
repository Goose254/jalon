// -- Imports bibliothèques --
import { GITLAB_AUTOMATION_TRIGGERS } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { isValidBranchPattern } from './glob.js'

const pattern = z.string().refine(isValidBranchPattern)
const trigger = z.enum(GITLAB_AUTOMATION_TRIGGERS)

export const createAutomationBody = z
  .object({
    linkId: z.uuid(),
    trigger,
    targetBranchPattern: pattern.nullable().optional(),
    targetStatusId: z.uuid(),
    fromDone: z.boolean().optional(),
    enabled: z.boolean().optional(),
  })
  .strict()

export const updateAutomationBody = z
  .object({
    trigger,
    targetBranchPattern: pattern.nullable(),
    targetStatusId: z.uuid(),
    fromDone: z.boolean(),
    enabled: z.boolean(),
  })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)

export type CreateAutomationBody = z.infer<typeof createAutomationBody>
export type UpdateAutomationBody = z.infer<typeof updateAutomationBody>
