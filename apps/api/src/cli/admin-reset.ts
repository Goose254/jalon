// -- Imports bibliothèques --
import type { INestApplicationContext } from '@nestjs/common'

// -- Imports internes --
import { InvitationError, InvitationService } from '../identity/invitation.service.js'

/**
 * Crée le lien de réinitialisation d'un compte actif et l'affiche. Les sessions du compte sont
 * révoquées ; l'ancien mot de passe et les anciens seconds facteurs valent jusqu'à l'usage du lien.
 * Renvoie le code de sortie du processus.
 */
export const adminReset = async (
  app: INestApplicationContext,
  email: string,
  print: (line: string) => void,
): Promise<number> => {
  try {
    const issued = await app.get(InvitationService).createReset({ email })
    print(
      `Réinitialisation créée pour ${email.trim().toLowerCase()}, valable jusqu'au ${issued.expiresAt.toISOString()}.`,
    )
    print('Les sessions du compte sont révoquées.')
    print(`Courriel : ${issued.mailSent ? 'envoyé' : 'non envoyé (lien à transmettre à la main)'}.`)
    print(`Lien : ${issued.link}`)
    return 0
  } catch (error) {
    if (error instanceof InvitationError) {
      print(`Refusé : ${error.message}`)
      return 1
    }
    throw error
  }
}
