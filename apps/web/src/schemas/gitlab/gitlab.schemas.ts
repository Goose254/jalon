// -- Imports bibliothèques --
import {
  GITLAB_AUTOMATION_TRIGGERS,
  GITLAB_BRANCH_NAME_MAX,
  GITLAB_CONNECTION_NAME_MAX,
  ISSUE_STATUS_CATEGORIES,
  isValidBranchName,
} from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type {
  AutomationList,
  CreatedBranch,
  CreatedMergeRequest,
  DeadEvent,
  Development,
  GitlabAutomation,
  GitlabConnection,
  GitlabConnectionChoice,
  GitlabHealthState,
  GitlabLink,
  ReconcileResult,
  UnlinkResult,
} from '@/types/gitlab/gitlab.types'

const connectionChoiceSchema = z.object({
  id: z.string(),
  name: z.string(),
  baseUrl: z.string(),
})

const connectionSchema = connectionChoiceSchema.extend({
  tokenHint: z.string(),
  tokenExpiresAt: z.string().nullable(),
  scopes: z.array(z.string()).nullable(),
  bot: z.object({ id: z.number(), username: z.string(), name: z.string() }),
  linkCount: z.number(),
  createdAt: z.string(),
})

const linkSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  connection: connectionChoiceSchema,
  gitlabProject: z.object({
    id: z.number(),
    path: z.string(),
    name: z.string(),
    webUrl: z.string().nullable(),
  }),
  defaultBranch: z.string().nullable(),
  enabled: z.boolean(),
  webhook: z.boolean(),
  syncReleasesIn: z.boolean(),
  syncReleasesOut: z.boolean(),
  reconciledAt: z.string().nullable(),
  createdAt: z.string(),
})

const HEALTH_STATES = [
  'ok',
  'hook_missing',
  'hook_disabled',
  'hook_url_changed',
  'no_webhook',
  'project_missing',
  'token_rejected',
  'unreachable',
] as const

const automationSchema = z.object({
  id: z.string(),
  link: z.object({ id: z.string(), repository: z.string() }),
  trigger: z.enum(GITLAB_AUTOMATION_TRIGGERS),
  targetBranchPattern: z.string().nullable(),
  targetStatus: z.object({
    id: z.string(),
    name: z.string(),
    category: z.enum(ISSUE_STATUS_CATEGORIES),
  }),
  fromDone: z.boolean(),
  enabled: z.boolean(),
  createdAt: z.string(),
})

const pipelineSchema = z
  .object({ status: z.string(), webUrl: z.string().nullable(), at: z.string() })
  .nullable()

const developmentSchema = z.object({
  links: z.array(
    z.object({
      id: z.string(),
      repository: z.string(),
      enabled: z.boolean(),
      defaultBranch: z.string().nullable(),
    }),
  ),
  branches: z.array(
    z.object({
      linkId: z.string(),
      repository: z.string(),
      name: z.string(),
      webUrl: z.string().nullable(),
      deleted: z.boolean(),
      lastPushCommits: z.number().nullable(),
      pipeline: pipelineSchema,
    }),
  ),
  commits: z.array(
    z.object({
      linkId: z.string(),
      repository: z.string(),
      sha: z.string(),
      title: z.string(),
      authorName: z.string(),
      committedAt: z.string(),
      webUrl: z.string().nullable(),
      branch: z.string().nullable(),
    }),
  ),
  commitCount: z.number(),
  mergeRequests: z.array(
    z.object({
      linkId: z.string(),
      repository: z.string(),
      iid: z.number(),
      title: z.string(),
      state: z.string(),
      sourceBranch: z.string(),
      targetBranch: z.string(),
      webUrl: z.string().nullable(),
      updatedAt: z.string(),
      pipeline: pipelineSchema,
    }),
  ),
  releases: z.array(
    z.object({
      linkId: z.string(),
      repository: z.string(),
      tag: z.string(),
      name: z.string(),
      webUrl: z.string().nullable(),
      releasedAt: z.string().nullable(),
    }),
  ),
})

const createdBranchSchema = z.object({
  linkId: z.string(),
  repository: z.string(),
  name: z.string(),
  webUrl: z.string().nullable(),
})

const createdMergeRequestSchema = z.object({
  linkId: z.string(),
  repository: z.string(),
  iid: z.number(),
  title: z.string(),
  state: z.string(),
  sourceBranch: z.string(),
  targetBranch: z.string(),
  webUrl: z.string().nullable(),
})

/** Lit GET /api/admin/integrations/gitlab/connections. */
export const parseConnections = (payload: unknown): GitlabConnection[] =>
  z.object({ connections: z.array(connectionSchema) }).parse(payload).connections

/** Lit une connexion (création, modification). */
export const parseConnection = (payload: unknown): GitlabConnection =>
  connectionSchema.parse(payload)

/** Lit GET /api/projects/:projectId/gitlab/connections. */
export const parseConnectionChoices = (payload: unknown): GitlabConnectionChoice[] =>
  z.object({ connections: z.array(connectionChoiceSchema) }).parse(payload).connections

/** Lit GET /api/projects/:projectId/gitlab/links. */
export const parseLinks = (payload: unknown): GitlabLink[] =>
  z.object({ links: z.array(linkSchema) }).parse(payload).links

/** Lit un lien (création, modification). */
export const parseLink = (payload: unknown): GitlabLink => linkSchema.parse(payload)

/** Lit la réponse du retrait d'un lien. */
export const parseUnlink = (payload: unknown): UnlinkResult =>
  z.object({ hookRemoved: z.boolean() }).parse(payload)

/** Lit GET /api/projects/:projectId/gitlab/links/:linkId/health. */
export const parseHealth = (payload: unknown): GitlabHealthState =>
  z.object({ state: z.enum(HEALTH_STATES) }).parse(payload).state

/** Lit la réponse d'une réconciliation. */
export const parseReconcile = (payload: unknown): ReconcileResult =>
  z
    .object({
      mergeRequests: z.number(),
      tags: z.number(),
      branches: z.number().optional(),
      commits: z.number().optional(),
      since: z.string().nullable().optional(),
    })
    .transform(
      (result: {
        mergeRequests: number
        tags: number
        branches?: number
        commits?: number
        since?: string | null
      }): ReconcileResult => ({
        mergeRequests: result.mergeRequests,
        tags: result.tags,
        branches: result.branches ?? 0,
        commits: result.commits ?? 0,
        since: result.since ?? null,
      }),
    )
    .parse(payload)

/** Lit GET /api/projects/:projectId/gitlab/events/dead. */
export const parseDeadEvents = (payload: unknown): DeadEvent[] =>
  z
    .object({
      events: z.array(
        z.object({
          id: z.string(),
          linkId: z.string(),
          repository: z.string(),
          kind: z.string(),
          receivedAt: z.string(),
          attempts: z.number(),
          error: z.string().nullable(),
        }),
      ),
    })
    .parse(payload).events

/** Lit GET /api/projects/:projectId/gitlab/automations. */
export const parseAutomations = (payload: unknown): AutomationList =>
  z
    .object({
      automations: z.array(automationSchema),
      links: z.array(
        z.object({
          id: z.string(),
          repository: z.string(),
          enabled: z.boolean(),
          webhook: z.boolean(),
        }),
      ),
    })
    .parse(payload)

/** Lit une règle (création, modification). */
export const parseAutomation = (payload: unknown): GitlabAutomation =>
  automationSchema.parse(payload)

/** Lit GET /api/projects/:projectId/issues/:number/development. */
export const parseDevelopment = (payload: unknown): Development => developmentSchema.parse(payload)

/** Lit la réponse de la création d'une branche. */
export const parseCreatedBranch = (payload: unknown): CreatedBranch =>
  z.object({ branch: createdBranchSchema }).parse(payload).branch

/** Lit la réponse de la création d'une demande de fusion. */
export const parseCreatedMergeRequest = (payload: unknown): CreatedMergeRequest =>
  z.object({ mergeRequest: createdMergeRequestSchema }).parse(payload).mergeRequest

/** Nom d'une connexion saisi : sans espaces autour, de 1 à 100 caractères, comme côté serveur. */
export const connectionNameSchema = z.string().trim().min(1).max(GITLAB_CONNECTION_NAME_MAX)

/** Adresse d'une connexion saisie : un texte non vide ; le serveur juge de sa forme. */
export const connectionAddressSchema = z.string().trim().min(1).max(500)

/** Longueur minimale d'un jeton d'accès, la même que côté serveur. */
export const TOKEN_MIN: number = 8

/** Jeton saisi : au moins huit caractères une fois les espaces retirés. */
export const connectionTokenSchema = z.string().trim().min(TOKEN_MIN).max(500)

/** Projet GitLab saisi : son chemin complet ou son identifiant numérique. */
export const gitlabProjectSchema = z.string().trim().min(1).max(300)

/** Motif de branche d'une règle : lettres, chiffres, `.`, `_`, `-`, `/` et les jokers `*` et `?`. */
export const BRANCH_PATTERN: RegExp = /^[A-Za-z0-9._/*?-]{1,100}$/

/** Nom de branche saisi, jugé comme le serveur le juge. */
export const isBranchNameValid = (value: string): boolean => isValidBranchName(value)

/** Longueur maximale d'un nom de branche. */
export const BRANCH_NAME_MAX: number = GITLAB_BRANCH_NAME_MAX

/** Titre d'une demande de fusion : de 1 à 255 caractères. */
export const mergeRequestTitleSchema = z.string().trim().min(1).max(255)

/** Branche, étiquette ou commit de départ : lettres, chiffres, `.`, `_`, `-` et `/`. */
export const REF_PATTERN: RegExp = /^[A-Za-z0-9._/-]{1,200}$/
