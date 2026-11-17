/*
 * Les charges de webhook que GitLab envoie, bâties sur les exemples de sa documentation : push, étiquette, demande de
 * fusion, pipeline et publication. Chaque constructeur prend le projet GitLab et ce qui change d'un test à l'autre.
 */

// -- Imports internes --
import type { FakeProject } from './fake-gitlab.js'

const ZERO = '0'.repeat(40)

const projectOf = (project: FakeProject): Record<string, unknown> => ({
  id: project.id,
  name: project.name,
  web_url: project.web_url,
  path_with_namespace: project.path_with_namespace,
  default_branch: project.default_branch,
})

export const sha = (seed: number): string => seed.toString(16).padStart(40, '0')

export type CommitInput = { id: string; message: string; timestamp?: string }

export const pushPayload = (
  project: FakeProject,
  input: {
    branch: string
    commits?: CommitInput[]
    total?: number
    userId?: number
    deleted?: boolean
    created?: boolean
  },
): Record<string, unknown> => {
  const commits = input.commits ?? []

  return {
    object_kind: 'push',
    event_name: 'push',
    before: input.created === true ? ZERO : sha(1),
    after: input.deleted === true ? ZERO : (commits[0]?.id ?? sha(2)),
    ref: `refs/heads/${input.branch}`,
    user_id: input.userId ?? 1,
    project_id: project.id,
    project: projectOf(project),
    commits: commits.map((commit) => ({
      id: commit.id,
      message: commit.message,
      title: commit.message.split('\n')[0],
      timestamp: commit.timestamp ?? '2026-03-02T10:00:00+00:00',
      url: `${project.web_url}/-/commit/${commit.id}`,
      author: { name: 'Alex Garcia', email: '[REDACTED]' },
    })),
    total_commits_count: input.total ?? commits.length,
  }
}

export const tagPayload = (
  project: FakeProject,
  input: { tag: string; deleted?: boolean },
): Record<string, unknown> => ({
  object_kind: 'tag_push',
  event_name: 'tag_push',
  before: ZERO,
  after: input.deleted === true ? ZERO : sha(9),
  ref: `refs/tags/${input.tag}`,
  user_id: 1,
  project_id: project.id,
  project: projectOf(project),
})

export const mergeRequestPayload = (
  project: FakeProject,
  input: {
    iid: number
    action: string
    title?: string
    description?: string
    source?: string
    target?: string
    state?: string
    updatedAt?: string
    userId?: number
    legacyTime?: boolean
  },
): Record<string, unknown> => ({
  object_kind: 'merge_request',
  event_type: 'merge_request',
  user: { id: input.userId ?? 1, name: 'Alex Garcia', username: 'agarcia' },
  project: projectOf(project),
  object_attributes: {
    iid: input.iid,
    id: 90 + input.iid,
    title: input.title ?? 'Une demande',
    description: input.description ?? '',
    state: input.state ?? 'opened',
    source_branch: input.source ?? 'feature',
    target_branch: input.target ?? project.default_branch,
    url: `${project.web_url}/-/merge_requests/${input.iid}`,
    updated_at:
      input.legacyTime === true
        ? '2026-03-02 10:00:00 UTC'
        : (input.updatedAt ?? '2026-03-02T10:00:00.000Z'),
    merged_at: null,
    action: input.action,
    unknown_new_field: { anything: true },
  },
})

export const pipelinePayload = (
  project: FakeProject,
  input: {
    id: number
    ref: string
    status: string
    iid?: number
    createdAt?: string
    finishedAt?: string | null
  },
): Record<string, unknown> => ({
  object_kind: 'pipeline',
  object_attributes: {
    id: input.id,
    ref: input.ref,
    sha: sha(3),
    tag: false,
    status: input.status,
    url: `${project.web_url}/-/pipelines/${input.id}`,
    created_at: input.createdAt ?? '2026-03-02T10:00:00.000Z',
    finished_at: input.finishedAt ?? null,
  },
  merge_request: input.iid === undefined ? null : { iid: input.iid },
  project: projectOf(project),
})

export const releasePayload = (
  project: FakeProject,
  input: { tag: string; name?: string; description?: string; action?: string },
): Record<string, unknown> => ({
  object_kind: 'release',
  id: 1,
  tag: input.tag,
  name: input.name ?? input.tag,
  description: input.description ?? '',
  url: `${project.web_url}/-/releases/${input.tag}`,
  released_at: '2026-03-03T08:00:00.000Z',
  action: input.action ?? 'create',
  project: projectOf(project),
})
