// -- Imports internes --
import type { MergeRequestEvent, PushEvent, TagEvent } from './event-types.js'
import type { GitlabCommit, GitlabMergeRequest, GitlabTag } from '../client/gitlab-schemas.js'

/**
 * Une demande de fusion lue par l'API devient l'événement normalisé que les gestionnaires attendent. Une demande fusionnée
 * ou fermée porte l'action qui l'a produite, avec la personne qui l'a faite ; une demande ouverte est une simple mise à
 * jour : rejouer « ouverte » pourrait ramener en arrière un ticket qui a avancé depuis.
 */
export const mergeRequestEventOf = (mr: GitlabMergeRequest): MergeRequestEvent => ({
  kind: 'merge_request',
  iid: mr.iid,
  title: mr.title,
  description: mr.description ?? '',
  state: mr.state,
  sourceBranch: mr.source_branch,
  targetBranch: mr.target_branch,
  url: mr.web_url ?? null,
  updatedAt: mr.updated_at,
  mergedAt: mr.merged_at ?? null,
  action: mr.state === 'merged' ? 'merge' : mr.state === 'closed' ? 'close' : 'update',
  actorId:
    (mr.state === 'merged' ? mr.merge_user?.id : mr.state === 'closed' ? mr.closed_by?.id : null) ??
    mr.author?.id ??
    null,
})

/** Date d'une étiquette : sa création, à défaut la date de son commit. */
export const tagDateOf = (tag: GitlabTag): Date | null =>
  tag.created_at ?? tag.commit?.created_at ?? null

export const tagEventOf = (tag: GitlabTag): TagEvent => ({
  kind: 'tag',
  tag: tag.name,
  deleted: false,
  actorId: null,
  releasedAt: tagDateOf(tag),
})

/**
 * Des commits lus par l'API sur une branche, présentés comme l'envoi que GitLab aurait signalé. Le total n'est pas
 * connu : l'affichage garde celui d'un envoi réel, s'il y en a eu.
 */
export const pushEventOf = (
  branch: string,
  commits: readonly GitlabCommit[],
  projectWebUrl: string,
  at: Date,
): PushEvent => ({
  kind: 'push',
  branch,
  deleted: false,
  actorId: null,
  projectWebUrl,
  total: null,
  commits: commits.map((commit) => ({
    sha: commit.id,
    title: commit.title ?? commit.message?.split('\n')[0] ?? '',
    message: commit.message ?? commit.title ?? '',
    authorName: commit.author_name ?? '',
    committedAt: commit.committed_date ?? commit.created_at ?? at,
    url: commit.web_url ?? null,
  })),
})
