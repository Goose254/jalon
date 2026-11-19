// -- Imports internes --
import { ApiClientError } from '@/services/api/client'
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
  'hook_forbidden',
  'hook_url_rejected',
  'app_origin_unreachable',
  'webhook_exists',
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

/** Ce que GitLab a reproché à l'adresse du webhook : un ensemble fermé, jamais son texte. */
export const HOOK_REJECTIONS = ['local_address', 'unresolved_host', 'invalid_url', 'other'] as const

export type HookRejection = (typeof HOOK_REJECTIONS)[number]

/** Ce qu'un refus d'adresse de webhook ajoute au motif : l'origine que Jalon a proposée et la classe du refus. */
export type GitlabRefusalDetail = {
  origin: string | null
  cause: HookRejection
}

const ORIGIN = /^[a-z][a-z0-9+.-]*:\/\/[^\s/]{1,200}$/i

/** Origine et classe d'un refus d'adresse ; l'origine n'est reprise que si elle a la forme d'une origine. */
export const gitlabRefusalDetail = (error: Error): GitlabRefusalDetail => {
  const payload: unknown = error instanceof ApiClientError ? error.payload : null
  const field = (name: string): unknown =>
    typeof payload === 'object' && payload !== null && name in payload
      ? (payload as Record<string, unknown>)[name]
      : undefined
  const origin: unknown = field('origin')
  const cause: HookRejection | undefined = HOOK_REJECTIONS.find(
    (known: HookRejection): boolean => known === field('cause'),
  )

  return {
    origin: typeof origin === 'string' && ORIGIN.test(origin) ? origin : null,
    cause: cause ?? 'other',
  }
}

/** Clé du texte d'un refus, la classe du refus d'adresse comprise. */
export type GitlabTextKey = GitlabErrorKey | `hook_url_rejected_${Exclude<HookRejection, 'other'>}`

/** Clé du texte d'un refus : celle du motif, plus précise quand GitLab a refusé l'adresse du webhook pour une raison connue. */
export const gitlabTextKey = (error: Error): GitlabTextKey => {
  const key: GitlabErrorKey = gitlabErrorKey(error)
  if (key !== 'hook_url_rejected') {
    return key
  }
  const { cause } = gitlabRefusalDetail(error)

  return cause === 'other' ? key : `hook_url_rejected_${cause}`
}
