// -- Imports bibliothèques --
import type { EnvironmentItem } from '@jalon/shared'

// -- Imports internes --
import type { Env } from '../config/env.js'
import {
  INVITATION_PER_ADDRESS,
  OIDC_PER_ADDRESS,
  PASSWORD_PER_ACCOUNT,
  PASSWORD_PER_ADDRESS,
  RATE_WINDOW_MS,
  SECOND_FACTOR_ATTEMPTS,
} from '../rate-limit/rate-limit.constants.js'
import { SESSION_ABSOLUTE_MS, SESSION_IDLE_MS } from '../session/session.constants.js'

const item = (
  name: string,
  value: number | string | boolean,
  unit: EnvironmentItem['unit'],
): EnvironmentItem => ({
  name,
  value: String(value),
  unit,
})

/** Valeurs que seul l'environnement ou le code règle, listées pour qu'un administrateur les voie. */
export const environmentItems = (env: Env): EnvironmentItem[] => [
  item('SESSION_IDLE', SESSION_IDLE_MS, 'ms'),
  item('SESSION_ABSOLUTE', SESSION_ABSOLUTE_MS, 'ms'),
  item('RATE_WINDOW', RATE_WINDOW_MS, 'ms'),
  item('PASSWORD_PER_ADDRESS', PASSWORD_PER_ADDRESS, 'count'),
  item('PASSWORD_PER_ACCOUNT', PASSWORD_PER_ACCOUNT, 'count'),
  item('SECOND_FACTOR_ATTEMPTS', SECOND_FACTOR_ATTEMPTS, 'count'),
  item('INVITATION_PER_ADDRESS', INVITATION_PER_ADDRESS, 'count'),
  item('OIDC_PER_ADDRESS', OIDC_PER_ADDRESS, 'count'),
  item('ATTACHMENT_MAX_BYTES', env.ATTACHMENT_MAX_BYTES, 'bytes'),
  item('COLLAB_MAX_UPDATE_BYTES', env.COLLAB_MAX_UPDATE_BYTES, 'bytes'),
  item('COLLAB_MAX_DOCUMENT_BYTES', env.COLLAB_MAX_DOCUMENT_BYTES, 'bytes'),
  item('COLLAB_MAX_OPEN_DOCUMENTS', env.COLLAB_MAX_OPEN_DOCUMENTS, 'count'),
  item('COLLAB_MAX_DOCUMENTS_PER_USER', env.COLLAB_MAX_DOCUMENTS_PER_USER, 'count'),
  item('COLLAB_STORE_DELAY_MS', env.COLLAB_STORE_DELAY_MS, 'ms'),
  item('COLLAB_UPGRADES_PER_USER', env.COLLAB_UPGRADES_PER_USER, 'count'),
  item('COLLAB_UPGRADES_PER_ADDRESS', env.COLLAB_UPGRADES_PER_ADDRESS, 'count'),
  item('PAGE_VERSION_MAX', env.PAGE_VERSION_MAX, 'count'),
  item('PAGE_VERSION_IDLE_MS', env.PAGE_VERSION_IDLE_MS, 'ms'),
  item('WEBHOOK_DISABLE_AFTER', env.WEBHOOK_DISABLE_AFTER, 'count'),
  item('TRUSTED_PROXY_HOPS', env.TRUSTED_PROXY_HOPS, 'count'),
  item(
    'OUTBOUND_ALLOW_PRIVATE_NETWORKS',
    env.OUTBOUND_ALLOW_PRIVATE_NETWORKS ??
      env.GITLAB_ALLOW_PRIVATE_NETWORKS ??
      env.NODE_ENV !== 'production',
    'text',
  ),
]
