// -- Imports bibliothèques --
import type { INestApplicationContext } from '@nestjs/common'

// -- Imports internes --
import { InvitationError, InvitationService } from '../identity/invitation.service.js'
import { UserService } from '../identity/user.service.js'

/**
 * Invite le premier administrateur et affiche le lien d'invitation. Refuse dès qu'un administrateur
 * actif existe. Renvoie le code de sortie du processus.
 */
export const adminInvite = async (
  app: INestApplicationContext,
  email: string,
  print: (line: string) => void,
): Promise<number> => {
  if (await app.get(UserService).hasActiveInstanceAdmin()) {
    print(
      "Refusé : un administrateur actif existe déjà. Les invitations passent par l'administration.",
    )
    return 1
  }
  try {
    const issued = await app.get(InvitationService).create({ email, grantsAdmin: true })
    print(
      `Invitation créée pour ${email.trim().toLowerCase()}, valable jusqu'au ${issued.expiresAt.toISOString()}.`,
    )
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
