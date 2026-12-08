// -- Imports bibliothèques --
import { ISSUE_STATUS_CATEGORIES, SPRINT_STATES, VERSION_STATES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { epicColorSchema, issueSchema, statusRef } from '@/schemas/issues/issues.schemas'
import { userRefSchema } from '@/schemas/shared/userRef.schemas'
import type { Issue } from '@/types/issues/issues.types'
import type {
  EpicPage,
  Roadmap,
  SprintChoice,
  Version,
  VersionIssuePage,
  VersionSummary,
} from '@/types/releases/releases.types'

const totals = z.object({
  issues: z.number(),
  points: z.number(),
  doneIssues: z.number(),
  donePoints: z.number(),
})

const versionSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  startDate: z.string().nullable(),
  releaseDate: z.string().nullable(),
  state: z.enum(VERSION_STATES),
  releasedAt: z.string().nullable(),
  totals,
})

const issueType = z.object({
  id: z.string(),
  name: z.string(),
  icon: z.string(),
  color: z.string(),
  isEpic: z.boolean(),
  isSubtask: z.boolean().default(false),
})

const epicSchema = z.object({
  id: z.string(),
  key: z.string(),
  number: z.number(),
  title: z.string(),
  epicColor: epicColorSchema,
  version: z.number().default(1),
  status: z.object({
    id: z.string(),
    name: z.string(),
    category: z.enum(ISSUE_STATUS_CATEGORIES),
  }),
  assignee: userRefSchema.nullable(),
  startDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  progress: z.object({
    total: z.number(),
    todo: z.number(),
    inProgress: z.number(),
    done: z.number(),
    points: z.object({ total: z.number(), done: z.number() }),
  }),
})

const epicPage = z.object({ epics: z.array(epicSchema), total: z.number(), beyond: z.number() })

/** Lit une version (création, modification, livraison, archivage). */
export const parseVersion = (payload: unknown): Version => versionSchema.parse(payload)

/** Lit GET /versions. */
export const parseVersions = (payload: unknown): Version[] =>
  z.object({ versions: z.array(versionSchema) }).parse(payload).versions

/** Lit GET /versions/:versionId/issues. */
export const parseVersionIssuePage = (payload: unknown): VersionIssuePage =>
  z
    .object({
      issues: z.array(issueSchema),
      total: z.number(),
      nextCursor: z.string().nullable(),
    })
    .parse(payload) as VersionIssuePage & { issues: Issue[] }

/** Lit GET /versions/:versionId/summary. */
export const parseVersionSummary = (payload: unknown): VersionSummary =>
  z
    .object({
      version: versionSchema,
      gitlabReleaseSync: z.boolean(),
      groups: z.array(
        z.object({
          type: issueType,
          total: z.number(),
          points: z.number(),
          issues: z.array(
            z.object({
              id: z.string(),
              key: z.string(),
              number: z.number(),
              title: z.string(),
              points: z.number().nullable(),
              status: statusRef,
            }),
          ),
          beyond: z.number(),
        }),
      ),
    })
    .parse(payload)

/** Lit GET /epics. */
export const parseEpicPage = (payload: unknown): EpicPage => epicPage.parse(payload)

/** Lit GET /roadmap. */
export const parseRoadmap = (payload: unknown): Roadmap =>
  epicPage.extend({ versions: z.array(versionSchema) }).parse(payload)

/** Lit GET /sprints : seuls le nom et l'état servent à choisir un sprint. */
export const parseSprintChoices = (payload: unknown): SprintChoice[] =>
  z
    .object({
      sprints: z.array(
        z.object({ id: z.string(), name: z.string(), state: z.enum(SPRINT_STATES) }),
      ),
    })
    .parse(payload).sprints
