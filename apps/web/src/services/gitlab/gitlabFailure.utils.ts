// -- Imports internes --
import { reasonOf, statusOf } from '@/services/api/error.utils'

/** Motifs nommés des refus du lien GitLab : 400 de validation, 409 d'état et 502 de GitLab. */
export const GITLAB_REASONS = [
  'address_invalid',
  'address_https_required',
  'address_private_network',
  'token_scope_missing',
  'connection_in_use',
  'gitlab_link_exists',
  'gitlab_project_not_found',
  'hook_refused',
  'link_disabled',
  'link_required',
  'no_link',
  'branch_exists',
  'branch_missing',
  'ref_not_found',
  'merge_request_exists',
  'merge_request_rejected',
  'automation_invalid',
  'event_not_dead',
  'gitlab_unreachable',
  'gitlab_token_rejected',
  'gitlab_forbidden',
  'gitlab_error',
  'gitlab_unexpected',
] as const

export type GitlabReason = (typeof GITLAB_REASONS)[number]

/** Clé du texte d'un refus : motif nommé, sinon droits retirés, élément disparu, limite de débit ou échec. */
export type GitlabErrorKey = GitlabReason | 'forbidden' | 'notFound' | 'rateLimited' | 'generic'

/**
 * Clé du texte d'un refus. Le texte vient toujours de l'interface : ni le message du serveur ni son corps ne
 * sont repris, pour qu'aucune saisie (le jeton en particulier) ne revienne à l'écran.
 */
export const gitlabErrorKey = (error: Error): GitlabErrorKey => {
  const reason: string | undefined = reasonOf(error)
  const named: GitlabReason | undefined = GITLAB_REASONS.find(
    (known: GitlabReason): boolean => known === reason,
  )
  if (named !== undefined) {
    return named
  }
  const status: number | undefined = statusOf(error)

  return status === 403
    ? 'forbidden'
    : status === 404
      ? 'notFound'
      : status === 429
        ? 'rateLimited'
        : 'generic'
}
