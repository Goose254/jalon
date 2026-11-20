// -- Imports bibliothèques --
import { BadRequestException, ConflictException } from '@nestjs/common'

// -- Imports internes --
import { SecretKeyMissingError, SettingsRefusal } from './settings.types.js'

/** Traduit un refus d'écriture des réglages en réponse HTTP ; une autre erreur remonte telle quelle. */
export const rethrowSettingsError = (error: unknown): never => {
  if (error instanceof SettingsRefusal) {
    if (error.reason === 'locked') {
      throw new ConflictException({
        statusCode: 409,
        message: 'Réglage imposé par la configuration du serveur.',
        reason: 'locked',
      })
    }
    throw new BadRequestException({
      statusCode: 400,
      message: 'Valeur requise manquante.',
      reason: error.reason,
    })
  }
  if (error instanceof SecretKeyMissingError) {
    throw new ConflictException({
      statusCode: 409,
      message: 'La clé de chiffrement du serveur est absente.',
      reason: 'encryption_key_missing',
    })
  }
  throw error
}
