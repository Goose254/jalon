// -- Imports internes --
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'
import type { GitlabErrorKey } from '@/services/gitlab/gitlabFailure.utils'
import type { GitlabHealthState } from '@/types/gitlab/gitlab.types'

/** Ton de la pastille de chaque état de santé : vert quand tout va bien, orange quand GitLab a déjà dit non ou n'a pas répondu, rouge quand le lien est cassé. */
export const HEALTH_TONES: Record<GitlabHealthState, StatusTone> = {
  ok: 'ok',
  hook_missing: 'danger',
  hook_disabled: 'warn',
  hook_url_changed: 'warn',
  no_webhook: 'neutral',
  project_missing: 'danger',
  token_rejected: 'danger',
  unreachable: 'warn',
}

/** Nom du groupe des deux modes de réception : les cartes de même nom s'excluent. */
export const LINK_MODE_GROUP: string = 'gitlab-link-mode'

/** Refus après lesquels relier le dépôt sans webhook est la suite logique : GitLab ne peut pas appeler Jalon. */
export const NO_WEBHOOK_OFFERS: readonly GitlabErrorKey[] = [
  'app_origin_unreachable',
  'hook_url_rejected',
]
