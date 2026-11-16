// -- Imports bibliothèques --
import { HttpStatus, UnauthorizedException } from '@nestjs/common'

/** Motif exposé quand l'état en attente d'un second facteur est absent ou expiré. */
export const PENDING_EXPIRED_REASON = 'pending_expired'

/**
 * 401 d'un second facteur dont l'état en attente n'existe plus. Le texte reste le texte neutre ; seul le
 * motif s'y ajoute, et il ne dit rien du compte : il ne dépend que de l'absence de l'état.
 */
export class PendingExpiredException extends UnauthorizedException {
  constructor() {
    super({
      statusCode: HttpStatus.UNAUTHORIZED,
      message: 'Authentification requise.',
      reason: PENDING_EXPIRED_REASON,
    })
  }
}
