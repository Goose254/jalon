// -- Imports internes --
import type { SealedPlace } from '../crypto/sealed-place.js'

/** Jetons des connexions GitLab et secrets des crochets entrants. */
export const GITLAB_SEALED_PLACES: readonly SealedPlace[] = [
  {
    id: 'gitlab.connection-token',
    table: 'gitlab_connection',
    column: 'token_sealed',
    idColumn: 'id',
    sealedBy: ['gitlab/connections/connection.service.ts'],
  },
  {
    id: 'gitlab.link-hook-secret',
    table: 'gitlab_link',
    column: 'hook_secret_sealed',
    idColumn: 'id',
    sealedBy: ['gitlab/links/link.service.ts'],
  },
]
