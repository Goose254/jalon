// -- Imports bibliothèques --
import { SPRINT_STATES, VERSION_STATES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { SprintView } from '../../planning/sprints/sprint.types.js'
import type { VersionView } from '../../planning/versions/version.types.js'
import { dateOnly, dateTime, isoOrNull } from '../core/dto.js'
import { pageOf } from '../core/pagination.js'

const totals = z.object({
  issues: z.number().int(),
  points: z.number(),
  doneIssues: z.number().int(),
  donePoints: z.number(),
})

export const versionSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    description: z.string(),
    startDate: dateOnly.nullable(),
    releaseDate: dateOnly.nullable(),
    state: z.enum(VERSION_STATES),
    releasedAt: dateTime.nullable(),
    totals,
  })
  .meta({ id: 'Version' })

export const versionPageSchema = pageOf(versionSchema, 'VersionPage')

export const toVersion = (version: VersionView): z.infer<typeof versionSchema> => ({
  id: version.id,
  name: version.name,
  description: version.description,
  startDate: version.startDate,
  releaseDate: version.releaseDate,
  state: version.state,
  releasedAt: isoOrNull(version.releasedAt),
  totals: { ...version.totals },
})

export const sprintSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    goal: z.string(),
    state: z.enum(SPRINT_STATES),
    startDate: dateOnly.nullable(),
    endDate: dateOnly.nullable(),
    startedAt: dateTime.nullable(),
    completedAt: dateTime.nullable(),
    totals,
  })
  .meta({ id: 'Sprint' })

export const sprintPageSchema = pageOf(sprintSchema, 'SprintPage')

export const toSprint = (sprint: SprintView): z.infer<typeof sprintSchema> => ({
  id: sprint.id,
  name: sprint.name,
  goal: sprint.goal,
  state: sprint.state,
  startDate: sprint.startDate,
  endDate: sprint.endDate,
  startedAt: isoOrNull(sprint.startedAt),
  completedAt: isoOrNull(sprint.completedAt),
  totals: { ...sprint.totals },
})
