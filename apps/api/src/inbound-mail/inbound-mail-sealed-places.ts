// -- Imports internes --
import type { SealedPlace } from '../crypto/sealed-place.js'

/** Jetons des adresses du courriel entrant des projets, chiffrés pour être réaffichés. */
export const INBOUND_MAIL_SEALED_PLACES: readonly SealedPlace[] = [
  {
    id: 'project-mail.token',
    table: 'project_mail_inbox',
    column: 'token_sealed',
    idColumn: 'id',
    sealedBy: ['inbound-mail/project-mail.service.ts'],
  },
]
