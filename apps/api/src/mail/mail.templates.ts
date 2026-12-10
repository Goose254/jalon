// -- Imports internes --
import type { MailContent, MailContext } from './mail.types.js'

/** Pied commun des courriels adressés à une personne qui a un compte : où régler ce qu'elle reçoit. */
const preferencesFooter = (preferencesUrl: string): string[] => [
  '',
  `Préférences de notification : ${preferencesUrl}`,
]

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
    ...preferencesFooter(context.preferencesUrl),
  ].join('\n'),
})

/** Courriel d'un ticket attribué : la clé, le titre et le lien, rien du contenu du ticket. */
export const assignedMail = (
  to: string,
  key: string,
  title: string,
  link: string,
  preferencesUrl: string,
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
    ...preferencesFooter(preferencesUrl),
  ].join('\n'),
})

/** Courriel d'une mention dans un commentaire : la clé, le titre et le lien, rien du commentaire. */
export const mentionedMail = (
  to: string,
  key: string,
  title: string,
  link: string,
  preferencesUrl: string,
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
    ...preferencesFooter(preferencesUrl),
  ].join('\n'),
})

/** Courriel d'un commentaire sur un ticket observé : la clé, le titre et le lien, rien du commentaire. */
export const commentedMail = (
  to: string,
  key: string,
  title: string,
  link: string,
  preferencesUrl: string,
): MailContent => ({
  to,
  subject: `Nouveau commentaire sur ${key}`,
  text: [
    'Bonjour,',
    '',
    `Un commentaire a été ajouté au ticket ${key} que vous observez : ${title}`,
    '',
    link,
    '',
    'Vous pouvez désactiver ces courriels dans les préférences de notification de votre compte.',
    ...preferencesFooter(preferencesUrl),
  ].join('\n'),
})

/** Courriel d'un changement de statut d'un ticket observé : la clé, le titre et le lien. */
export const statusChangedMail = (
  to: string,
  key: string,
  title: string,
  link: string,
  preferencesUrl: string,
): MailContent => ({
  to,
  subject: `Changement de statut de ${key}`,
  text: [
    'Bonjour,',
    '',
    `Le statut du ticket ${key} que vous observez a changé : ${title}`,
    '',
    link,
    '',
    'Vous pouvez désactiver ces courriels dans les préférences de notification de votre compte.',
    ...preferencesFooter(preferencesUrl),
  ].join('\n'),
})

/** Courriel d'une règle d'automatisation qui signale un ticket : le nom de la règle, la clé et le titre. */
export const automationMail = (
  to: string,
  key: string,
  title: string,
  rule: string,
  link: string,
  preferencesUrl: string,
): MailContent => ({
  to,
  subject: `Règle d'automatisation sur ${key}`,
  text: [
    'Bonjour,',
    '',
    `La règle d'automatisation « ${rule} » vous signale le ticket ${key} : ${title}`,
    '',
    link,
    '',
    'Vous pouvez désactiver ces courriels dans les préférences de notification de votre compte.',
    ...preferencesFooter(preferencesUrl),
  ].join('\n'),
})

/** Courriel d'une mention dans un commentaire de page : le titre et le lien, rien du commentaire. */
export const pageMentionedMail = (
  to: string,
  title: string,
  link: string,
  preferencesUrl: string,
): MailContent => ({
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
    ...preferencesFooter(preferencesUrl),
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
    ...preferencesFooter(context.preferencesUrl),
  ].join('\n'),
})

/** Courriel envoyé à la nouvelle adresse : le lien qui confirme le changement, sa durée et ce qu'il fait. */
export const emailChangeConfirmMail = (
  to: string,
  link: string,
  expiresAt: Date,
  context: MailContext,
): MailContent => ({
  to,
  subject: `Confirmez votre nouvelle adresse ${context.instanceName}`,
  text: [
    'Bonjour,',
    '',
    `Cette adresse a été indiquée comme nouvelle adresse d'un compte ${context.instanceName}. Pour la confirmer, ouvrez le lien ci-dessous`,
    'depuis votre session ; vos autres sessions seront alors fermées :',
    '',
    link,
    '',
    `Ce lien ne peut servir qu'une fois et expire le ${context.formatDate(expiresAt)}.`,
    '',
    "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.",
    ...preferencesFooter(context.preferencesUrl),
  ].join('\n'),
})

/** Courriel envoyé à l'ancienne adresse : une demande de changement est en cours, sans lien pour l'accepter. */
export const emailChangeNoticeMail = (
  to: string,
  newEmail: string,
  context: MailContext,
): MailContent => ({
  to,
  subject: `Changement d'adresse demandé sur ${context.instanceName}`,
  text: [
    'Bonjour,',
    '',
    `Un changement de l'adresse de votre compte ${context.instanceName} vers ${newEmail} vient d'être demandé.`,
    "Il ne prend effet que si le lien envoyé à cette nouvelle adresse est ouvert depuis votre session. Si vous n'êtes pas à l'origine",
    'de cette demande, changez votre mot de passe sans attendre.',
    ...preferencesFooter(context.preferencesUrl),
  ].join('\n'),
})

/** Un événement d'un résumé : une ligne de texte et, quand il existe, le lien qui l'ouvre. */
export type DigestLine = { text: string; link: string }

/** Résumé quotidien : ce qui s'est passé depuis le précédent, un événement par ligne. */
export const digestMail = (
  to: string,
  lines: readonly DigestLine[],
  context: MailContext,
): MailContent => ({
  to,
  subject: `Résumé de vos notifications ${context.instanceName}`,
  text: [
    'Bonjour,',
    '',
    `Voici ce qui s'est passé sur ${context.instanceName} depuis votre dernier résumé :`,
    '',
    ...lines.flatMap((line) => [`- ${line.text}`, `  ${line.link}`]),
    ...preferencesFooter(context.preferencesUrl),
  ].join('\n'),
})
