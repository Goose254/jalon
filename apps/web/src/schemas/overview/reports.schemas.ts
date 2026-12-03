// -- Imports bibliothèques --
import {
  FLOW_GROUPS,
  ISSUE_STATUS_CATEGORIES,
  REPORT_METRICS,
  SPRINT_STATES,
  VERSION_STATES,
} from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type {
  Burndown,
  CumulativeFlow,
  CycleTime,
  ReportsIndex,
  Velocity,
  VersionReport,
} from '@/types/overview/reports.types'

const nullableNumber = z.number().nullable()

const day = z.object({
  date: z.string(),
  scope: nullableNumber,
  done: nullableNumber,
  remaining: nullableNumber,
  ideal: nullableNumber,
})

const change = z.object({
  date: z.string(),
  added: z.number(),
  removed: z.number(),
  addedWeight: z.number(),
  removedWeight: z.number(),
  estimate: z.number(),
})

const indexSchema = z.object({
  available: z.boolean(),
  hasIssues: z.boolean(),
  sprints: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      state: z.enum(SPRINT_STATES),
      startedAt: z.string().nullable(),
      completedAt: z.string().nullable(),
    }),
  ),
  versions: z.array(z.object({ id: z.string(), name: z.string(), state: z.enum(VERSION_STATES) })),
})

const burndownSchema = z.object({
  sprint: z.object({
    id: z.string(),
    name: z.string(),
    state: z.enum(SPRINT_STATES),
    startDate: z.string().nullable(),
    endDate: z.string().nullable(),
  }),
  metric: z.enum(REPORT_METRICS),
  committed: z.number(),
  days: z.array(day),
  changes: z.array(change),
  truncated: z.boolean(),
})

const tally = z.object({ issues: z.number(), points: z.number() })

const velocitySchema = z.object({
  sprints: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      completedAt: z.string(),
      committed: tally,
      completed: tally,
    }),
  ),
  average: z.object({ committedPoints: z.number(), completedPoints: z.number() }).nullable(),
})

const flowSchema = z.object({
  from: z.string(),
  to: z.string(),
  group: z.enum(FLOW_GROUPS),
  series: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      category: z.enum(ISSUE_STATUS_CATEGORIES).nullable(),
    }),
  ),
  days: z.array(z.object({ date: z.string(), counts: z.array(z.number()), total: z.number() })),
})

const cycleSchema = z.object({
  from: z.string(),
  to: z.string(),
  truncated: z.boolean(),
  stats: z.object({
    count: z.number(),
    median: nullableNumber,
    p85: nullableNumber,
    min: nullableNumber,
    max: nullableNumber,
  }),
  points: z.array(
    z.object({ key: z.string(), title: z.string(), finishedAt: z.string(), days: z.number() }),
  ),
  distribution: z.array(z.object({ from: z.number(), to: z.number(), count: z.number() })),
  withoutStart: z.number(),
})

const versionSchema = z.object({
  version: z.object({
    id: z.string(),
    name: z.string(),
    state: z.enum(VERSION_STATES),
    startDate: z.string().nullable(),
    releaseDate: z.string().nullable(),
  }),
  metric: z.enum(REPORT_METRICS),
  from: z.string(),
  to: z.string(),
  clipped: z.boolean(),
  days: z.array(day),
  changes: z.array(change),
  remaining: z.array(
    z.object({
      key: z.string(),
      number: z.number(),
      title: z.string(),
      status: z.string(),
      points: nullableNumber,
    }),
  ),
  remainingTotal: z.number(),
  truncated: z.boolean(),
})

export const parseReportsIndex = (data: unknown): ReportsIndex => indexSchema.parse(data)
export const parseBurndown = (data: unknown): Burndown => burndownSchema.parse(data)
export const parseVelocity = (data: unknown): Velocity => velocitySchema.parse(data)
export const parseCumulativeFlow = (data: unknown): CumulativeFlow => flowSchema.parse(data)
export const parseCycleTime = (data: unknown): CycleTime => cycleSchema.parse(data)
export const parseVersionReport = (data: unknown): VersionReport => versionSchema.parse(data)
