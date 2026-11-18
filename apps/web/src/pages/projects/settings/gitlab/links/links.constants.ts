// -- Imports internes --
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'
import type { GitlabHealthState } from '@/types/gitlab/gitlab.types'

/** Ton de la pastille de chaque état de santé : vert quand tout va bien, orange quand GitLab a déjà dit non ou n'a pas répondu, rouge quand le lien est cassé. */
export const HEALTH_TONES: Record<GitlabHealthState, StatusTone> = {
  ok: 'ok',
  hook_missing: 'danger',
  hook_disabled: 'warn',
  hook_url_changed: 'warn',
  project_missing: 'danger',
  token_rejected: 'danger',
  unreachable: 'warn',
}
