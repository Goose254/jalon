// -- Imports internes --
import type { MergeRequestEvent, TagEvent } from './event-types.js'
import type { GitlabMergeRequest, GitlabTag } from '../client/gitlab-schemas.js'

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
