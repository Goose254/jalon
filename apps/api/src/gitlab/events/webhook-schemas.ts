/*
 * Formes des charges de webhook GitLab dont l'application dépend, et leur traduction en événements normalisés. Chaque
 * schéma ne nomme que les champs lus et tolère les autres : un nom de champ qui change se corrige ici, à une ligne.
 * La réconciliation produit les mêmes événements normalisés depuis l'API REST.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type {
  GitlabEvent,
  MergeRequestAction,
  MergeRequestEvent,
  PipelineEvent,
  PushEvent,
  ReleaseEvent,
  TagEvent,
} from './event-types.js'
import { gitlabTime } from '../client/gitlab-time.js'
import { parseShape } from '../client/shape.js'

const id = z.number().int()
const ZERO_SHA = /^0+$/

const project = z.object({ id, web_url: z.string().optional() })

const pushCommit = z.object({
  id: z.string(),
  message: z.string(),
  title: z.string().optional(),
  timestamp: gitlabTime,
  url: z.string().optional(),
  author: z.object({ name: z.string().optional() }).optional(),
})

const pushSchema = z.object({
  before: z.string(),
  after: z.string(),
  ref: z.string(),
  user_id: id.nullish(),
  project,
  commits: z.array(pushCommit).default([]),
  total_commits_count: z.number().int().nonnegative().optional(),
})

const tagPushSchema = z.object({
  after: z.string(),
  ref: z.string(),
  user_id: id.nullish(),
  project,
})

const mergeRequestWebhookSchema = z.object({
  user: z.object({ id }).nullish(),
  project,
  object_attributes: z.object({
    iid: id,
    title: z.string(),
    description: z.string().nullish(),
    state: z.string(),
    source_branch: z.string(),
    target_branch: z.string(),
    url: z.string().optional(),
    updated_at: gitlabTime,
    merged_at: gitlabTime.nullish(),
    action: z.string().optional(),
  }),
})

const pipelineSchema = z.object({
  object_attributes: z.object({
    id,
    ref: z.string(),
    sha: z.string(),
    status: z.string(),
    tag: z.boolean().default(false),
    url: z.string().optional(),
    created_at: gitlabTime,
    finished_at: gitlabTime.nullish(),
  }),
  merge_request: z.object({ iid: id }).nullish(),
  project,
})

const releaseSchema = z.object({
  tag: z.string(),
  name: z.string().nullish(),
  description: z.string().nullish(),
  url: z.string().optional(),
  released_at: gitlabTime.nullish(),
  action: z.string().optional(),
  project,
})

const BRANCH_PREFIX = 'refs/heads/'
const TAG_PREFIX = 'refs/tags/'

const MERGE_REQUEST_ACTIONS: Record<string, MergeRequestAction> = {
  open: 'open',
  reopen: 'reopen',
  close: 'close',
  merge: 'merge',
  update: 'update',
}

export const mergeRequestActionOf = (action: string | undefined): MergeRequestAction =>
  action === undefined ? 'update' : (MERGE_REQUEST_ACTIONS[action] ?? 'other')

/** Un événement normalisé et l'identifiant GitLab du projet dont il parle ; `null` pour un genre ou une référence ignorés. */
export type ParsedWebhook = { event: GitlabEvent; gitlabProjectId: number } | null

const pushOf = (payload: unknown): ParsedWebhook => {
  const body = parseShape(pushSchema, payload, 'webhook push')
  if (!body.ref.startsWith(BRANCH_PREFIX)) {
    return null
  }
  const event: PushEvent = {
    kind: 'push',
    branch: body.ref.slice(BRANCH_PREFIX.length),
    deleted: ZERO_SHA.test(body.after),
    actorId: body.user_id ?? null,
    projectWebUrl: body.project.web_url ?? null,
    total: body.total_commits_count ?? body.commits.length,
    commits: body.commits.map((commit) => ({
      sha: commit.id,
      title: commit.title ?? commit.message.split('\n')[0] ?? '',
      message: commit.message,
      authorName: commit.author?.name ?? '',
      committedAt: commit.timestamp,
      url: commit.url ?? null,
    })),
  }

  return { event, gitlabProjectId: body.project.id }
}

const tagOf = (payload: unknown): ParsedWebhook => {
  const body = parseShape(tagPushSchema, payload, 'webhook tag_push')
  if (!body.ref.startsWith(TAG_PREFIX)) {
    return null
  }
  const event: TagEvent = {
    kind: 'tag',
    tag: body.ref.slice(TAG_PREFIX.length),
    deleted: ZERO_SHA.test(body.after),
    actorId: body.user_id ?? null,
    releasedAt: null,
  }

  return { event, gitlabProjectId: body.project.id }
}

const mergeRequestOf = (payload: unknown): ParsedWebhook => {
  const body = parseShape(mergeRequestWebhookSchema, payload, 'webhook merge_request')
  const attributes = body.object_attributes
  const event: MergeRequestEvent = {
    kind: 'merge_request',
    iid: attributes.iid,
    title: attributes.title,
    description: attributes.description ?? '',
    state: attributes.state,
    sourceBranch: attributes.source_branch,
    targetBranch: attributes.target_branch,
    url: attributes.url ?? null,
    updatedAt: attributes.updated_at,
    mergedAt: attributes.merged_at ?? null,
    action: mergeRequestActionOf(attributes.action),
    actorId: body.user?.id ?? null,
  }

  return { event, gitlabProjectId: body.project.id }
}

const pipelineOf = (payload: unknown): ParsedWebhook => {
  const body = parseShape(pipelineSchema, payload, 'webhook pipeline')
  const attributes = body.object_attributes
  const event: PipelineEvent = {
    kind: 'pipeline',
    id: attributes.id,
    ref: attributes.ref,
    sha: attributes.sha,
    status: attributes.status,
    tag: attributes.tag,
    mergeRequestIid: body.merge_request?.iid ?? null,
    url: attributes.url ?? null,
    at: attributes.finished_at ?? attributes.created_at,
  }

  return { event, gitlabProjectId: body.project.id }
}

const releaseOf = (payload: unknown): ParsedWebhook => {
  const body = parseShape(releaseSchema, payload, 'webhook release')
  const event: ReleaseEvent = {
    kind: 'release',
    tag: body.tag,
    name: body.name ?? body.tag,
    description: body.description ?? '',
    url: body.url ?? null,
    releasedAt: body.released_at ?? null,
    deleted: body.action === 'delete',
  }

  return { event, gitlabProjectId: body.project.id }
}

const PARSERS: Record<string, (payload: unknown) => ParsedWebhook> = {
  push: pushOf,
  tag_push: tagOf,
  merge_request: mergeRequestOf,
  pipeline: pipelineOf,
  release: releaseOf,
}

/** Traduit une charge stockée selon son genre (`object_kind`) ; un genre que l'application ne lit pas donne `null`. */
export const parseWebhook = (kind: string, payload: unknown): ParsedWebhook =>
  PARSERS[kind]?.(payload) ?? null
