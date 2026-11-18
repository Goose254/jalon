// -- Imports internes --
import type { ConnectionField } from '@/pages/admin/integrations/integrations.types'
import type { GitlabErrorKey } from '@/services/gitlab/gitlabFailure.utils'

const BY_FIELD: Partial<Record<GitlabErrorKey, ConnectionField>> = {
  address_invalid: 'baseUrl',
  address_https_required: 'baseUrl',
  address_private_network: 'baseUrl',
  gitlab_unreachable: 'baseUrl',
  connection_in_use: 'baseUrl',
  token_scope_missing: 'token',
  gitlab_token_rejected: 'token',
  gitlab_forbidden: 'token',
}

/** Champ de la boîte de connexion que le refus concerne ; nul quand il ne vise aucun champ en particulier. */
export const connectionFieldOf = (key: GitlabErrorKey): ConnectionField | null =>
  BY_FIELD[key] ?? null
