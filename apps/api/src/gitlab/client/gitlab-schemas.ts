/*
 * Formes des réponses de l'API REST v4 dont l'application dépend. Chaque schéma ne nomme que les champs lus et tolère
 * les autres : un nom de champ qui change côté GitLab se corrige ici, à une seule ligne.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { gitlabTime } from './gitlab-time.js'

const id = z.number().int()

export const userSchema = z.object({ id, username: z.string(), name: z.string() })

/** `GET /personal_access_tokens/self` : portées et échéance du jeton employé. */
export const tokenSelfSchema = z.object({
  scopes: z.array(z.string()),
  expires_at: z.string().nullish(),
})

export const projectSchema = z.object({
  id,
  name: z.string(),
  path_with_namespace: z.string(),
  web_url: z.string(),
  default_branch: z.string().nullish(),
})

/** Crochet de projet : `alert_status` vaut `executable`, `temporarily_disabled` ou `disabled` selon la version. */
export const hookSchema = z.object({
  id,
  url: z.string().optional(),
  alert_status: z.string().optional(),
})

export const branchSchema = z.object({
  name: z.string(),
  web_url: z.string().optional(),
  commit: z.object({ id: z.string() }).optional(),
})

/** Commit d'une demande de fusion ; la date de commit, à défaut celle de création. */
export const commitSchema = z.object({
  id: z.string(),
  title: z.string().nullish(),
  message: z.string().nullish(),
  author_name: z.string().nullish(),
  committed_date: gitlabTime.nullish(),
  created_at: gitlabTime.nullish(),
  web_url: z.string().optional(),
})

export const mergeRequestSchema = z.object({
  iid: id,
  title: z.string(),
  description: z.string().nullish(),
  state: z.string(),
  source_branch: z.string(),
  target_branch: z.string(),
  web_url: z.string().optional(),
  updated_at: gitlabTime,
  merged_at: gitlabTime.nullish(),
  author: z.object({ id }).nullish(),
  merge_user: z.object({ id }).nullish(),
  closed_by: z.object({ id }).nullish(),
})

export const tagSchema = z.object({
  name: z.string(),
  target: z.string(),
  created_at: gitlabTime.nullish(),
  commit: z.object({ created_at: gitlabTime.nullish() }).nullish(),
  release: z.object({ tag_name: z.string() }).nullish(),
})

export const releaseSchema = z.object({
  tag_name: z.string(),
  name: z.string().nullish(),
  released_at: gitlabTime.nullish(),
})

export type GitlabUser = z.infer<typeof userSchema>
export type GitlabTokenSelf = z.infer<typeof tokenSelfSchema>
export type GitlabProject = z.infer<typeof projectSchema>
export type GitlabHook = z.infer<typeof hookSchema>
export type GitlabBranch = z.infer<typeof branchSchema>
export type GitlabCommit = z.infer<typeof commitSchema>
export type GitlabMergeRequest = z.infer<typeof mergeRequestSchema>
export type GitlabTag = z.infer<typeof tagSchema>
export type GitlabRelease = z.infer<typeof releaseSchema>
