// -- Imports bibliothèques --
import { ForbiddenException, HttpStatus } from '@nestjs/common'

/** Motif exposé quand la session d'un invité vise une route hors de sa surface. */
export const GUEST_ONLY_REASON = 'guest_only'

/**
 * 403 d'un invité hors de sa surface. Le texte reste le texte neutre ; le motif dit seulement à l'interface que la
 * session est celle d'un invité, pour qu'elle le mène à son espace. Il ne nomme ni la route ni ce qu'elle sert.
 */
export class GuestOnlyException extends ForbiddenException {
  constructor() {
    super({ statusCode: HttpStatus.FORBIDDEN, message: 'Accès refusé.', reason: GUEST_ONLY_REASON })
  }
}
