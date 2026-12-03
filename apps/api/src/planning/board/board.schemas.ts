// -- Imports bibliothèques --
import { ISSUE_LABELS_MAX, ISSUE_LABEL_MAX_LENGTH } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { atMostOnePlacement, placementFields } from '../rank/rank.schemas.js'

/** Tickets servis au plus par colonne du tableau ; le reste est compté. */
export const BOARD_COLUMN_CAP = 200

const text = (max: number): z.ZodString =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\0]+$/)

/** Un paramètre répété forme une liste ; une valeur seule en vaut une d'un élément. */
const list = <T extends z.ZodType>(item: T, max = 50) =>
  z.preprocess(
    (value) => (typeof value === 'string' ? [value] : value),
    z.array(item).min(1).max(max),
  )

/** Les filtres du tableau : responsable, epic, type, étiquettes et texte du titre. */
export const boardQuery = z
  .object({
    assignee: list(z.union([z.uuid(), z.literal('none'), z.literal('me')])),
    epic: z.union([z.uuid(), z.literal('none')]),
    type: list(z.uuid()),
    label: list(text(ISSUE_LABEL_MAX_LENGTH), ISSUE_LABELS_MAX),
    q: text(200),
    /** `true` montre les sous-tâches comme des cartes ; sinon, elles ne se voient que dans l'avancement de leur parent. */
    subtasks: z.enum(['true', 'false']).transform((value) => value === 'true'),
  })
  .partial()
  .strict()

export type BoardQuery = z.infer<typeof boardQuery>

/** Déplacer une carte : son ticket et sa version, la colonne visée (un statut) et une place dans cette colonne. */
export const moveCardBody = z
  .object({
    issueId: z.uuid(),
    version: z.number().int().min(1),
    statusId: z.uuid(),
    /** Confirme que les sous-tâches non terminées passent aussi au statut terminé du parent. */
    confirmSubtasks: z.boolean().optional(),
    ...placementFields,
  })
  .strict()
  .refine(atMostOnePlacement)

export type MoveCardBody = z.infer<typeof moveCardBody>
