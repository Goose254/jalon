/*
 * Tickets récurrents d'un projet : ce qu'une récurrence crée, et quand. Le serveur et l'interface lisent les mêmes
 * schémas ; le calcul des dates est dans `recurrence-time.ts`, celui du titre dans `recurrence-title.ts`.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { isTimeZone } from './settings.js'

/** Récurrences par projet. */
export const RECURRENCES_MAX = 30
export const RECURRENCE_NAME_MAX = 80
/** Échéance du ticket créé, en jours après sa création. */
export const RECURRENCE_DUE_DAYS_MAX = 365
/** Occurrences qu'une fin « après N occurrences » accepte au plus. */
export const RECURRENCE_COUNT_MAX = 1000
/** Intervalle le plus long de chaque sorte de calendrier : en jours, en semaines, en mois. */
export const RECURRENCE_EVERY_MAX = { daily: 365, weekly: 52, monthly: 24 } as const
/** Échecs de suite après lesquels une récurrence est mise en pause. */
export const RECURRENCE_FAILURES_MAX = 5
/** Lignes du journal gardées par récurrence. */
export const RECURRENCE_RUNS_KEPT = 50

export const RECURRENCE_FREQUENCIES = ['daily', 'weekly', 'monthly'] as const

export type RecurrenceFrequencyKind = (typeof RECURRENCE_FREQUENCIES)[number]

export const RECURRENCE_END_KINDS = ['never', 'date', 'count'] as const

export type RecurrenceEndKind = (typeof RECURRENCE_END_KINDS)[number]

export const RECURRENCE_ASSIGNEE_TARGETS = ['nobody', 'lead', 'user'] as const

export type RecurrenceAssigneeTarget = (typeof RECURRENCE_ASSIGNEE_TARGETS)[number]

/** Ce qui empêche une récurrence enregistrée de créer son ticket : l'état « À corriger ». */
export const RECURRENCE_PROBLEMS = [
  'type_missing',
  'type_subtask',
  'required_field_missing',
  'member_unavailable',
  'no_lead',
  'time_zone_invalid',
] as const

export type RecurrenceProblem = (typeof RECURRENCE_PROBLEMS)[number]

/** `missed` : l'heure est passée pendant un arrêt, et une occurrence plus récente a pris sa place. */
export const RECURRENCE_OUTCOMES = ['created', 'skipped', 'missed', 'failed'] as const

export type RecurrenceOutcome = (typeof RECURRENCE_OUTCOMES)[number]

/** Motifs courts d'une occurrence sans ticket, affichés dans le journal. */
export const RECURRENCE_REASONS = [
  ...RECURRENCE_PROBLEMS,
  'previous_open',
  'rejected',
  'error',
] as const

export type RecurrenceReason = (typeof RECURRENCE_REASONS)[number]

export const recurrenceFrequencySchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('daily'),
      every: z.int().min(1).max(RECURRENCE_EVERY_MAX.daily),
      /** Vrai : l'intervalle compte les jours du lundi au vendredi seulement. */
      workingDays: z.boolean(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('weekly'),
      every: z.int().min(1).max(RECURRENCE_EVERY_MAX.weekly),
      /** Jours de la semaine, de 1 (lundi) à 7 (dimanche). */
      weekdays: z
        .array(z.int().min(1).max(7))
        .min(1)
        .max(7)
        .refine((days) => new Set(days).size === days.length)
        .transform((days) => [...days].sort((a, b) => a - b)),
    })
    .strict(),
  z
    .object({
      kind: z.literal('monthly'),
      every: z.int().min(1).max(RECURRENCE_EVERY_MAX.monthly),
      /** Un jour absent d'un mois court devient son dernier jour. */
      day: z.union([z.int().min(1).max(31), z.literal('last')]),
    })
    .strict(),
])

export type RecurrenceFrequency = z.infer<typeof recurrenceFrequencySchema>

export const recurrenceEndSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('never') }).strict(),
  /** Dernier jour possible, inclus. */
  z.object({ kind: z.literal('date'), date: z.iso.date() }).strict(),
  z.object({ kind: z.literal('count'), count: z.int().min(1).max(RECURRENCE_COUNT_MAX) }).strict(),
])

export type RecurrenceEnd = z.infer<typeof recurrenceEndSchema>

const scheduleShape = {
  frequency: recurrenceFrequencySchema,
  /** Heure locale du fuseau, entière. */
  hour: z.int().min(0).max(23),
  timeZone: z.string().trim().min(1).max(64),
  startDate: z.iso.date(),
  end: recurrenceEndSchema,
}

/** Un calendrier tel qu'il est enregistré : son fuseau peut avoir disparu depuis. */
export const storedRecurrenceScheduleSchema = z.object(scheduleShape)

export type RecurrenceSchedule = z.infer<typeof storedRecurrenceScheduleSchema>

export const recurrenceScheduleSchema = z
  .object({ ...scheduleShape, timeZone: scheduleShape.timeZone.refine(isTimeZone) })
  .strict()
  .refine(({ startDate, end }) => end.kind !== 'date' || end.date >= startDate, {
    path: ['end'],
  })

export const recurrenceAssigneeSchema = z.discriminatedUnion('to', [
  z.object({ to: z.literal('nobody') }).strict(),
  z.object({ to: z.literal('lead') }).strict(),
  z.object({ to: z.literal('user'), userId: z.uuid() }).strict(),
])

export type RecurrenceAssignee = z.infer<typeof recurrenceAssigneeSchema>
