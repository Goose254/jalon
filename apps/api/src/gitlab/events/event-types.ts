// -- Imports internes --
import type { LinkRecord } from '../links/link.types.js'

/** Ce qu'un gestionnaire sait du lien et de l'instant de l'événement. */
export type EventContext = {
  link: LinkRecord
  /** Clé du projet de l'application : seuls ses tickets sont reconnus. */
  projectKey: string
  /** Origine de la connexion : toute adresse affichée doit y être. */
  origin: string
  /** Instant de l'événement (sa réception), pour ne pas écraser un état plus récent par un plus ancien. */
  at: Date
}

export type PushCommit = {
  sha: string
  title: string
  message: string
  authorName: string
  committedAt: Date
  url: string | null
}

export type PushEvent = {
  kind: 'push'
  branch: string
  deleted: boolean
  actorId: number | null
  projectWebUrl: string | null
  commits: PushCommit[]
  /** Nombre total de commits de l'envoi : GitLab n'en détaille que 20. Nul quand la source ne le dit pas. */
  total: number | null
}

export type TagEvent = {
  kind: 'tag'
  tag: string
  deleted: boolean
  actorId: number | null
  releasedAt: Date | null
}

export type MergeRequestAction = 'open' | 'reopen' | 'close' | 'merge' | 'update' | 'other'

export type MergeRequestEvent = {
  kind: 'merge_request'
  iid: number
  title: string
  description: string
  state: string
  sourceBranch: string
  targetBranch: string
  url: string | null
  updatedAt: Date
  mergedAt: Date | null
  action: MergeRequestAction
  actorId: number | null
}

export type PipelineEvent = {
  kind: 'pipeline'
  id: number
  ref: string
  sha: string
  status: string
  tag: boolean
  mergeRequestIid: number | null
  url: string | null
  /** Instant de l'état : la fin du pipeline quand il est fini, sinon sa création. */
  at: Date
}

export type ReleaseEvent = {
  kind: 'release'
  tag: string
  name: string
  description: string
  url: string | null
  releasedAt: Date | null
  deleted: boolean
}

export type GitlabEvent = PushEvent | TagEvent | MergeRequestEvent | PipelineEvent | ReleaseEvent
