// -- Imports bibliothèques --
import {
  TIME_ESTIMATE_MAX_MINUTES,
  TIME_LOG_MAX_MINUTES,
  TIME_LOG_MIN_MINUTES,
  TIME_NOTE_MAX,
  TIME_REPORT_GROUPS,
  TIME_REPORT_MAX_DAYS,
} from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { daysBetween } from '../reports/engine/days.js'

const day = z.iso.date()
const minutes = z.number().int().min(TIME_LOG_MIN_MINUTES).max(TIME_LOG_MAX_MINUTES)
const note = z.string().trim().max(TIME_NOTE_MAX)

/** Une saisie : la durée en minutes, le jour travaillé et une note facultative en texte brut. */
export const createWorkLogBody = z
  .object({ minutes, workedOn: day, note: note.optional() })
  .strict()

export type NewWorkLog = z.infer<typeof createWorkLogBody>

/** Les champs changés d'une saisie ; un corps vide est refusé. */
export const updateWorkLogBody = z
  .object({ minutes: minutes.optional(), workedOn: day.optional(), note: note.optional() })
  .strict()
  .refine((body) => Object.keys(body).length > 0)

export type WorkLogChange = z.infer<typeof updateWorkLogBody>

/** L'estimation d'origine en minutes ; nulle pour la retirer. */
export const estimateBody = z
  .object({ minutes: z.number().int().min(0).max(TIME_ESTIMATE_MAX_MINUTES).nullable() })
  .strict()

/** Une période : `from` précède ou égale `to`, et elle ne dépasse pas `TIME_REPORT_MAX_DAYS` jours. */
const validRange = (range: { from: string; to: string }): boolean =>
  daysBetween(range.from, range.to) >= 0 && daysBetween(range.from, range.to) < TIME_REPORT_MAX_DAYS

/** Rapport de temps : une période d'au plus `TIME_REPORT_MAX_DAYS` jours et un regroupement. */
export const timeReportQuery = z
  .object({ from: day, to: day, group: z.enum(TIME_REPORT_GROUPS).default('person') })
  .strict()
  .refine(validRange)

export type TimeReportQuery = z.infer<typeof timeReportQuery>

/** Export du temps : la période seule. */
export const timeExportQuery = z.object({ from: day, to: day }).strict().refine(validRange)

export type TimeExportQuery = z.infer<typeof timeExportQuery>
