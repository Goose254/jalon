// -- Imports internes --
import type { MailContent } from './mail.types.js'

const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Europe/Paris',
})

/** Courriel d'invitation : le lien, sa durée de validité et ce qui attend la personne invitée. */
export const invitationMail = (to: string, link: string, expiresAt: Date): MailContent => ({
  to,
  subject: 'Invitation à rejoindre Jalon',
  text: [
    'Bonjour,',
    '',
    'Vous êtes invité(e) à créer votre compte Jalon. Ouvrez le lien ci-dessous pour choisir votre mot de passe',
    "et configurer une application d'authentification :",
    '',
    link,
    '',
    `Ce lien ne peut servir qu'une fois et expire le ${dateFormat.format(expiresAt)}.`,
    '',
    "Si vous n'attendiez pas cette invitation, ignorez ce message.",
  ].join('\n'),
})

/** Courriel de réinitialisation : le lien, sa durée de validité et ce qu'il remplace. */
export const resetMail = (to: string, link: string, expiresAt: Date): MailContent => ({
  to,
  subject: 'Réinitialisation de votre accès Jalon',
  text: [
    'Bonjour,',
    '',
    'Un administrateur a demandé la réinitialisation de votre accès Jalon. Ouvrez le lien ci-dessous pour choisir',
    "un nouveau mot de passe et configurer à nouveau un second facteur. L'ancien mot de passe et les anciens",
    "seconds facteurs restent valables jusqu'à l'usage du lien :",
    '',
    link,
    '',
    `Ce lien ne peut servir qu'une fois et expire le ${dateFormat.format(expiresAt)}.`,
    '',
    "Si vous n'attendiez pas ce message, ignorez-le et prévenez un administrateur.",
  ].join('\n'),
})
