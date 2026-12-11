// -- Imports bibliothèques --
import { CALENDAR_RANGE_MAX_DAYS } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { CalendarRange } from './calendar.types.js'
import { parseBody } from '../auth/request-context.js'
import { filterFromQuery, issueFilterSchema } from '../issues/issue-filter.js'
import type { IssueFilter } from '../issues/issue-filter.js'
import { daysBetween } from '../reports/engine/days.js'

const day = z.iso.date()

/** Une période : `from` précède ou égale `to`, et elle compte au plus `CALENDAR_RANGE_MAX_DAYS` jours. */
const rangeSchema = z
  .object({ from: day, to: day })
  .refine(
    (range) =>
      daysBetween(range.from, range.to) >= 0 &&
      daysBetween(range.from, range.to) < CALENDAR_RANGE_MAX_DAYS,
  )

/** Filtres du calendrier d'un projet : les paramètres de la liste des tickets, sous les mêmes noms. */
const projectFilterSchema = issueFilterSchema
  .pick({ assignee: true, type: true, parent: true, category: true })
  .strict()

/** Le calendrier personnel ne filtre que l'avancement : il sert les tickets assignés à l'appelant. */
const personalFilterSchema = issueFilterSchema.pick({ category: true }).strict()

/** La requête d'un calendrier jugée en entier : sa période, et le filtre de la liste qu'elle reprend. */
export type CalendarQuery = { range: CalendarRange; filter: IssueFilter }

/** Période et filtres d'un calendrier ; un paramètre inconnu, une date invalide ou une période trop longue sont une 400. */
export const parseCalendarQuery = (raw: unknown, personal: boolean): CalendarQuery => {
  const { from, to, ...rest } =
    typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const range = parseBody(rangeSchema, { from, to })
  const filter = parseBody(
    personal ? personalFilterSchema : projectFilterSchema,
    filterFromQuery(rest),
  )

  return { range, filter }
}
