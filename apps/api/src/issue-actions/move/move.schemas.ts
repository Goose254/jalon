// -- Imports bibliothèques --
import { z } from 'zod'

/** Correspondance choisie : l'identifiant d'un type ou d'un statut du projet d'origine vers celui du projet de destination. */
const choice = z.record(z.uuid(), z.uuid()).refine((map) => Object.keys(map).length <= 100)

export const movePreviewBody = z
  .object({
    targetProjectId: z.uuid(),
    typeMap: choice.optional(),
    statusMap: choice.optional(),
  })
  .strict()

export const moveIssueBody = z
  .object({
    targetProjectId: z.uuid(),
    version: z.number().int().min(1),
    typeMap: choice.optional(),
    statusMap: choice.optional(),
    /** Confirme l'abandon des valeurs de champs personnalisés qui n'existent pas dans le projet de destination. */
    confirmDrops: z.boolean().optional(),
  })
  .strict()

export type MovePreviewBody = z.infer<typeof movePreviewBody>
export type MoveIssueBody = z.infer<typeof moveIssueBody>
