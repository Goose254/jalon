// -- Imports bibliothèques --
import {
  FLOW_GROUPS,
  REPORT_MAX_DAYS,
  REPORT_METRICS,
  VELOCITY_SPRINTS_DEFAULT,
  VELOCITY_SPRINTS_MAX,
} from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { daysBetween } from './engine/days.js'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const metric = z.enum(REPORT_METRICS).default('points')

/** Une période : `from` précède ou égale `to`, et elle ne dépasse pas la durée maximale. */
const validRange = (range: { from?: string | undefined; to?: string | undefined }): boolean =>
  range.from === undefined ||
  range.to === undefined ||
  (daysBetween(range.from, range.to) >= 0 && daysBetween(range.from, range.to) < REPORT_MAX_DAYS)

/** Burndown : le sprint (le sprint actif sans précision) et la mesure. */
export const burndownQuery = z.object({ sprintId: z.uuid().optional(), metric }).strict()

export type BurndownQuery = z.infer<typeof burndownQuery>

export const velocityQuery = z
  .object({
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(VELOCITY_SPRINTS_MAX)
      .default(VELOCITY_SPRINTS_DEFAULT),
  })
  .strict()

export type VelocityQuery = z.infer<typeof velocityQuery>

/** Flux cumulé : la période (les trente derniers jours sans précision) et le regroupement. */
export const flowQuery = z
  .object({
    from: day.optional(),
    to: day.optional(),
    group: z.enum(FLOW_GROUPS).default('category'),
  })
  .strict()
  .refine(validRange)

export type FlowQuery = z.infer<typeof flowQuery>

export const cycleQuery = z
  .object({ from: day.optional(), to: day.optional() })
  .strict()
  .refine(validRange)

export type CycleQuery = z.infer<typeof cycleQuery>

export const versionReportQuery = z.object({ metric }).strict()

export type VersionReportQuery = z.infer<typeof versionReportQuery>
