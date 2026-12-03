// -- Imports bibliothèques --
import {
  ISSUE_BULK_MAX,
  ISSUE_LABELS_MAX,
  ISSUE_LABEL_MAX_LENGTH,
  ISSUE_PRIORITIES,
} from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { issueFilterSchema } from '../../issues/issue-filter.js'

const label = z.string().trim().min(1).max(ISSUE_LABEL_MAX_LENGTH)

/** Ce que l'action change ; chaque variante porte ses propres paramètres. */
export const bulkAction = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('status'),
    statusId: z.uuid(),
    /** Confirme que les sous-tâches non terminées d'un parent passent aussi au statut terminé. */
    confirmSubtasks: z.boolean().optional(),
  }),
  z.strictObject({ kind: z.literal('assignee'), assigneeId: z.uuid().nullable() }),
  z.strictObject({
    kind: z.literal('labels'),
    add: z.array(label).max(ISSUE_LABELS_MAX).optional(),
    remove: z.array(label).max(ISSUE_LABELS_MAX).optional(),
  }),
  z.strictObject({ kind: z.literal('priority'), priority: z.enum(ISSUE_PRIORITIES) }),
  z.strictObject({ kind: z.literal('sprint'), sprintId: z.uuid().nullable() }),
  z.strictObject({ kind: z.literal('version'), versionId: z.uuid().nullable() }),
  z.strictObject({ kind: z.literal('epic'), epicId: z.uuid().nullable() }),
  z.strictObject({ kind: z.literal('delete') }),
  z.strictObject({ kind: z.literal('archive') }),
  z.strictObject({ kind: z.literal('restore') }),
  z.strictObject({ kind: z.literal('watch') }),
  z.strictObject({ kind: z.literal('unwatch') }),
])

export type BulkActionBody = z.infer<typeof bulkAction>

/**
 * Une action en lot : sur des identifiants (au plus `ISSUE_BULK_MAX`) ou sur ce qu'un filtre retient (autant). `versions`
 * donne la version lue de chaque ticket, que l'écriture refuse si elle a changé ; sans elle, la version courante.
 * `dryRun` dit ce que l'action donnerait sans rien écrire (changement de statut seulement).
 */
export const bulkBody = z
  .strictObject({
    ids: z.array(z.uuid()).min(1).max(ISSUE_BULK_MAX).optional(),
    filter: issueFilterSchema.optional(),
    versions: z.record(z.uuid(), z.number().int().min(1)).optional(),
    action: bulkAction,
    dryRun: z.boolean().optional(),
  })
  .refine((body) => (body.ids === undefined) !== (body.filter === undefined))
  .refine((body) => body.dryRun !== true || body.action.kind === 'status')
  .refine((body) => body.filter?.project === undefined && body.filter?.sort === undefined)

export type BulkBody = z.infer<typeof bulkBody>

/** Archiver les tickets terminés depuis plus de `days` jours (la fenêtre du projet sans précision), dans une colonne ou dans toutes. */
export const archiveDoneBody = z.strictObject({
  statusId: z.uuid().optional(),
  days: z.number().int().min(1).max(3650).optional(),
})

export type ArchiveDoneBody = z.infer<typeof archiveDoneBody>
export type LabelsAction = Extract<BulkActionBody, { kind: 'labels' }>
export const LABELS_MAX = ISSUE_LABELS_MAX
