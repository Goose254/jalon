// -- Imports internes --
import type { SealedPlace, TransientSealedUse } from './sealed-place.js'
import {
  CREDENTIALS_SEALED_PLACES,
  CREDENTIALS_TRANSIENT_SEALED_USES,
} from '../credentials/credentials-sealed-places.js'
import { GITLAB_SEALED_PLACES } from '../gitlab/gitlab-sealed-places.js'
import { INBOUND_MAIL_SEALED_PLACES } from '../inbound-mail/inbound-mail-sealed-places.js'
import { OAUTH_TRANSIENT_SEALED_USES } from '../oauth/oauth-sealed-uses.js'
import { SETTINGS_SEALED_PLACES } from '../settings/settings-sealed-places.js'
import { WEBHOOK_SEALED_PLACES } from '../webhooks/webhook-sealed-places.js'

/** Tous les emplacements chiffrés de la base ; un test refuse une colonne ou un appel à `seal` qui n'y figure pas. */
export const SEALED_PLACES: readonly SealedPlace[] = [
  ...CREDENTIALS_SEALED_PLACES,
  ...GITLAB_SEALED_PLACES,
  ...INBOUND_MAIL_SEALED_PLACES,
  ...SETTINGS_SEALED_PLACES,
  ...WEBHOOK_SEALED_PLACES,
]

export const TRANSIENT_SEALED_USES: readonly TransientSealedUse[] = [
  ...CREDENTIALS_TRANSIENT_SEALED_USES,
  ...OAUTH_TRANSIENT_SEALED_USES,
]
