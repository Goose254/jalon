// -- Imports bibliothèques --
import { automationRuleShape, checkActionTargets } from '@jalon/shared'
import { z } from 'zod'

export const createRuleBody = z
  .object({ ...automationRuleShape, enabled: z.boolean().optional() })
  .strict()
  .superRefine(checkActionTargets)

/** Un changement partiel : la définition qui en résulte est revalidée en entier par le service. */
export const updateRuleBody = z
  .object({ ...automationRuleShape, enabled: z.boolean(), position: z.int().min(0).max(1000) })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)

export const enabledBody = z.object({ enabled: z.boolean() }).strict()

/** L'ordre complet : chaque identifiant une fois. */
export const ruleOrderBody = z
  .object({ ids: z.array(z.uuid()).max(1000) })
  .strict()
  .refine((body) => new Set(body.ids).size === body.ids.length)

export type CreateRuleBody = z.infer<typeof createRuleBody>
export type UpdateRuleBody = z.infer<typeof updateRuleBody>
