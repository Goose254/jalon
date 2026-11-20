// -- Imports internes --
import type { MailContent, MailContext } from './mail.types.js'

/** Courriel d'invitation : le lien, sa durée de validité et ce qui attend la personne invitée. */
export const invitationMail = (
  to: string,
  link: string,
  expiresAt: Date,
  context: MailContext,
): MailContent => ({
  to,
  subject: `Invitation à rejoindre ${context.instanceName}`,
  text: [
    'Bonjour,',
    '',
    `Vous êtes invité(e) à créer votre compte ${context.instanceName}. Ouvrez le lien ci-dessous pour choisir votre mot de passe`,
    "et configurer une application d'authentification :",
    '',
    link,
    '',
    `Ce lien ne peut servir qu'une fois et expire le ${context.formatDate(expiresAt)}.`,
    '',
    "Si vous n'attendiez pas cette invitation, ignorez ce message.",
  ].join('\n'),
})

/** Courriel de réinitialisation : le lien, sa durée de validité et ce qu'il remplace. */
export const resetMail = (
  to: string,
  link: string,
  expiresAt: Date,
  context: MailContext,
): MailContent => ({
  to,
  subject: `Réinitialisation de votre accès ${context.instanceName}`,
  text: [
    'Bonjour,',
    '',
    `Un administrateur a demandé la réinitialisation de votre accès ${context.instanceName}. Ouvrez le lien ci-dessous pour choisir`,
    "un nouveau mot de passe et configurer à nouveau un second facteur. L'ancien mot de passe et les anciens",
    "seconds facteurs restent valables jusqu'à l'usage du lien :",
    '',
    link,
    '',
    `Ce lien ne peut servir qu'une fois et expire le ${context.formatDate(expiresAt)}.`,
    '',
    "Si vous n'attendiez pas ce message, ignorez-le et prévenez un administrateur.",
  ].join('\n'),
})

/** Courriel d'un ticket attribué : la clé, le titre et le lien, rien du contenu du ticket. */
export const assignedMail = (
  to: string,
  key: string,
  title: string,
  link: string,
): MailContent => ({
  to,
  subject: `Ticket attribué : ${key}`,
  text: [
    'Bonjour,',
    '',
    `Le ticket ${key} vous a été attribué : ${title}`,
    '',
    link,
    '',
    'Vous pouvez désactiver ces courriels dans les préférences de notification de votre compte.',
  ].join('\n'),
})

/** Courriel d'une mention dans un commentaire : la clé, le titre et le lien, rien du commentaire. */
export const mentionedMail = (
  to: string,
  key: string,
  title: string,
  link: string,
): MailContent => ({
  to,
  subject: `Mention dans ${key}`,
  text: [
    'Bonjour,',
    '',
    `Vous avez été mentionné(e) dans un commentaire du ticket ${key} : ${title}`,
    '',
    link,
    '',
    'Vous pouvez désactiver ces courriels dans les préférences de notification de votre compte.',
  ].join('\n'),
})

/** Courriel d'une mention dans un commentaire de page : le titre et le lien, rien du commentaire. */
export const pageMentionedMail = (to: string, title: string, link: string): MailContent => ({
  to,
  subject: `Mention dans la page ${title}`,
  text: [
    'Bonjour,',
    '',
    `Vous avez été mentionné(e) dans un commentaire de la page : ${title}`,
    '',
    link,
    '',
    'Vous pouvez désactiver ces courriels dans les préférences de notification de votre compte.',
  ].join('\n'),
})

/** Courriel d'essai des réglages : prouve que le serveur de courrier remet un message à son destinataire. */
export const testMail = (to: string, context: MailContext, at: Date): MailContent => ({
  to,
  subject: `Essai du courrier de ${context.instanceName}`,
  text: [
    'Bonjour,',
    '',
    `Ce message prouve que ${context.instanceName} peut envoyer du courrier. Envoyé le ${context.formatDate(at)}.`,
    '',
    "Vous pouvez l'ignorer.",
  ].join('\n'),
})
