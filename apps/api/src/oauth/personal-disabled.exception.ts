// -- Imports bibliothèques --
import { HttpStatus, NotFoundException } from '@nestjs/common'

/** Motif d'une route de session des assistants quand les connexions personnelles sont coupées. */
export const PERSONAL_DISABLED_REASON = 'personal_disabled'

/**
 * 404 de l'écran de consentement quand l'administrateur n'a pas activé les connexions personnelles. Le texte reste le
 * texte neutre ; seul le motif s'y ajoute, qui ne dépend que de la configuration de l'instance.
 */
export class PersonalDisabledException extends NotFoundException {
  constructor() {
    super({
      statusCode: HttpStatus.NOT_FOUND,
      message: 'Introuvable.',
      reason: PERSONAL_DISABLED_REASON,
    })
  }
}
