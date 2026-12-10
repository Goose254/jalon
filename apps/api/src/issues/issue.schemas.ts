// -- Imports bibliothèques --
import { documentSchema } from '@jalon/editor'
import {
  EPIC_COLORS,
  ISSUE_LABELS_MAX,
  ISSUE_LABEL_MAX_LENGTH,
  ISSUE_PRIORITIES,
  ISSUE_TITLE_MAX,
  isValidPoints,
} from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { JsonObject } from './issue.types.js'

const title = z.string().trim().min(1).max(ISSUE_TITLE_MAX)

/** Un document riche valide, refusé tel quel sinon : rien n'est réparé. Le reste de l'API le manipule comme du JSON. */
export const issueDescription = documentSchema.transform(
  (document) => document as unknown as JsonObject,
)

/** Étiquettes rognées, sans doublon à la casse près (la première graphie reste), au plus `ISSUE_LABELS_MAX`. */
export const issueLabels = z
  .array(z.string().trim().min(1).max(ISSUE_LABEL_MAX_LENGTH))
  .max(ISSUE_LABELS_MAX * 2)
  .transform((names) => {
    const first = new Map<string, string>()
    for (const name of names) {
      if (!first.has(name.toLowerCase())) {
        first.set(name.toLowerCase(), name)
      }
    }

    return [...first.values()]
  })
  .refine((names) => names.length <= ISSUE_LABELS_MAX)

const dueDate = z.iso.date()

/** Points d'histoire : de 0 à 999, une décimale au plus. */
export const points = z.number().refine(isValidPoints)

/** Valeurs des champs personnalisés par clé de champ ; chaque valeur est jugée contre la définition du champ. */
const custom = z
  .record(z.string().min(1).max(60), z.json())
  .refine((values) => Object.keys(values).length <= 100)

const fields = {
  typeId: z.uuid(),
  title,
  description: issueDescription.nullable(),
  priority: z.enum(ISSUE_PRIORITIES),
  assigneeId: z.uuid().nullable(),
  parentId: z.uuid().nullable(),
  dueDate: dueDate.nullable(),
  startDate: dueDate.nullable(),
  points: points.nullable(),
  epicColor: z.enum(EPIC_COLORS).nullable(),
  sprintId: z.uuid().nullable(),
  fixVersionId: z.uuid().nullable(),
  labels: issueLabels,
  custom,
}

export const createIssueBody = z
  .object({
    typeId: fields.typeId,
    title: fields.title,
    description: fields.description.optional(),
    priority: fields.priority.optional(),
    assigneeId: fields.assigneeId.optional(),
    parentId: fields.parentId.optional(),
    dueDate: fields.dueDate.optional(),
    startDate: fields.startDate.optional(),
    points: fields.points.optional(),
    epicColor: fields.epicColor.optional(),
    sprintId: fields.sprintId.optional(),
    fixVersionId: fields.fixVersionId.optional(),
    labels: fields.labels.optional(),
    custom: fields.custom.optional(),
  })
  .strict()

export type CreateIssueBody = z.infer<typeof createIssueBody>

/** Les champs changés et la version d'où part l'écriture ; un corps sans aucun champ est refusé. */
export const updateIssueBody = z
  .object(fields)
  .partial()
  .extend({ version: z.number().int().min(1) })
  .strict()
  .refine((body) => Object.keys(body).length > 1)

export type UpdateIssueBody = z.infer<typeof updateIssueBody>

export const transitionBody = z
  .object({
    transitionId: z.uuid(),
    version: z.number().int().min(1),
    /** Confirme que les sous-tâches non terminées passent aussi au statut terminé du parent. */
    confirmSubtasks: z.boolean().optional(),
  })
  .strict()

export const ISSUE_PAGE_DEFAULT = 50
export const ISSUE_PAGE_MAX = 100

/** Pagination d'une liste ; les filtres ont leur propre schéma (`issueFilterSchema`). */
export const listPagingQuery = z.object({
  cursor: z.string().min(1).max(300).optional(),
  limit: z.coerce.number().int().min(1).max(ISSUE_PAGE_MAX).default(ISSUE_PAGE_DEFAULT),
})

export const historyQuery = z.object({
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(ISSUE_PAGE_MAX).default(ISSUE_PAGE_DEFAULT),
})

/** Numéro de ticket dans un chemin : un entier positif ; toute autre valeur désigne un ticket qui n'existe pas. */
export const issueNumberParam = z
  .string()
  .regex(/^[1-9][0-9]{0,8}$/)
  .transform(Number)

/** Archiver ou restaurer : la version lue du ticket, que l'écriture refuse si elle a changé ; sans elle, la courante. */
export const archiveIssueBody = z.object({ version: z.number().int().min(1).optional() }).strict()
