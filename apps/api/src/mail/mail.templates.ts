/*
 * Courriels en texte brut, écrits dans la langue de la personne destinataire : chaque modèle lit ses textes dans le
 * catalogue du contexte, jamais dans celui de qui a causé l'envoi.
 */

// -- Imports internes --
import type { MailContent, MailContext } from './mail.types.js'
import { fill } from '../i18n/messages.js'

/** Sujet et corps d'un courriel dans le catalogue, sans la formule d'appel ni le pied. */
type MailText = { subject: string; body: readonly string[] }

/** Pied commun des courriels adressés à une personne qui a un compte : où régler ce qu'elle reçoit. */
const preferencesFooter = (context: MailContext): string[] => [
  '',
  fill(context.messages.mail.preferencesFooter, { url: context.preferencesUrl }),
]

/**
 * Assemble un courriel : formule d'appel, sujet et corps remplis, lignes ajoutées telles quelles (un lien, une ligne
 * du résumé qui porte déjà un titre), et le pied des préférences quand la personne a un compte.
 */
const compose = (
  to: string,
  text: MailText,
  values: Readonly<Record<string, string>>,
  context: MailContext,
  options: { footer: boolean; extra?: readonly string[] },
): MailContent => ({
  to,
  subject: fill(text.subject, values),
  text: [
    context.messages.mail.greeting,
    '',
    ...text.body.map((line) => fill(line, values)),
    ...(options.extra ?? []),
    ...(options.footer ? preferencesFooter(context) : []),
  ].join('\n'),
})

/** Courriel d'une notification de ticket ou de page : une ligne, le lien, et la façon de couper ces courriels. */
const notification = (
  to: string,
  text: MailText,
  values: Readonly<Record<string, string>>,
  link: string,
  context: MailContext,
): MailContent =>
  compose(to, text, values, context, {
    footer: true,
    extra: ['', link, '', context.messages.mail.notificationsOff],
  })

/** Courriel d'invitation : le lien, sa durée de validité et ce qui attend la personne invitée. */
export const invitationMail = (
  to: string,
  link: string,
  expiresAt: Date,
  context: MailContext,
): MailContent =>
  compose(
    to,
    context.messages.mail.invitation,
    { instance: context.instanceName, link, expiresAt: context.formatDate(expiresAt) },
    context,
    { footer: false },
  )

/** Courriel de réinitialisation : le lien, sa durée de validité et ce qu'il remplace. */
export const resetMail = (
  to: string,
  link: string,
  expiresAt: Date,
  context: MailContext,
): MailContent =>
  compose(
    to,
    context.messages.mail.reset,
    { instance: context.instanceName, link, expiresAt: context.formatDate(expiresAt) },
    context,
    { footer: true },
  )

/** Courriel d'un ticket attribué : la clé, le titre et le lien, rien du contenu du ticket. */
export const assignedMail = (
  to: string,
  key: string,
  title: string,
  link: string,
  context: MailContext,
): MailContent => notification(to, context.messages.mail.assigned, { key, title }, link, context)

/** Courriel d'une mention dans un commentaire : la clé, le titre et le lien, rien du commentaire. */
export const mentionedMail = (
  to: string,
  key: string,
  title: string,
  link: string,
  context: MailContext,
): MailContent => notification(to, context.messages.mail.mentioned, { key, title }, link, context)

/** Courriel d'un commentaire sur un ticket observé : la clé, le titre et le lien, rien du commentaire. */
export const commentedMail = (
  to: string,
  key: string,
  title: string,
  link: string,
  context: MailContext,
): MailContent => notification(to, context.messages.mail.comment, { key, title }, link, context)

/** Courriel d'un changement de statut d'un ticket observé : la clé, le titre et le lien. */
export const statusChangedMail = (
  to: string,
  key: string,
  title: string,
  link: string,
  context: MailContext,
): MailContent =>
  notification(to, context.messages.mail.statusChanged, { key, title }, link, context)

/** Courriel d'une règle d'automatisation qui signale un ticket : le nom de la règle, la clé et le titre. */
export const automationMail = (
  to: string,
  key: string,
  title: string,
  rule: string,
  link: string,
  context: MailContext,
): MailContent =>
  notification(to, context.messages.mail.automation, { key, title, rule }, link, context)

/** Courriel d'une mention dans un commentaire de page : le titre et le lien, rien du commentaire. */
export const pageMentionedMail = (
  to: string,
  title: string,
  link: string,
  context: MailContext,
): MailContent => notification(to, context.messages.mail.pageMentioned, { title }, link, context)

/** Courriel d'essai des réglages : prouve que le serveur de courrier remet un message à son destinataire. */
export const testMail = (to: string, context: MailContext, at: Date): MailContent =>
  compose(
    to,
    context.messages.mail.test,
    { instance: context.instanceName, sentAt: context.formatDate(at) },
    context,
    { footer: true },
  )

/** Courriel envoyé à la nouvelle adresse : le lien qui confirme le changement, sa durée et ce qu'il fait. */
export const emailChangeConfirmMail = (
  to: string,
  link: string,
  expiresAt: Date,
  context: MailContext,
): MailContent =>
  compose(
    to,
    context.messages.mail.emailChangeConfirm,
    { instance: context.instanceName, link, expiresAt: context.formatDate(expiresAt) },
    context,
    { footer: true },
  )

/** Courriel envoyé à l'ancienne adresse : une demande de changement est en cours, sans lien pour l'accepter. */
export const emailChangeNoticeMail = (
  to: string,
  newEmail: string,
  context: MailContext,
): MailContent =>
  compose(
    to,
    context.messages.mail.emailChangeNotice,
    { instance: context.instanceName, newEmail },
    context,
    { footer: true },
  )

/**
 * Courriel à un invité : jamais le pied des préférences des membres, mais le lien de connexion et la façon de couper
 * ces courriels depuis son compte invité. Le lien ouvre la page de connexion, il ne donne accès à rien par lui-même.
 */
const toGuest = (
  to: string,
  text: MailText,
  values: Readonly<Record<string, string>>,
  link: string,
  context: MailContext,
): MailContent =>
  compose(to, text, values, context, {
    footer: false,
    extra: ['', ...context.messages.mail.guestFooter.map((line) => fill(line, { link }))],
  })

/** Courriel d'un partage à un invité : le nom de l'élément et le lien de connexion. */
export const guestSharedMail = (
  to: string,
  item: string,
  link: string,
  context: MailContext,
): MailContent =>
  compose(
    to,
    context.messages.mail.guestShared,
    { instance: context.instanceName, item, link },
    context,
    { footer: false },
  )

/** Courriel d'un invité rattaché à un projet ou un espace : le nom de la portée et le lien de connexion. */
export const guestAttachedMail = (
  to: string,
  scope: string,
  link: string,
  context: MailContext,
): MailContent =>
  compose(
    to,
    context.messages.mail.guestAttached,
    { instance: context.instanceName, scope, link },
    context,
    { footer: false },
  )

/** Courriel d'un commentaire que l'invité peut lire : la clé, le titre et le texte du commentaire tel qu'il le voit. */
export const guestCommentMail = (
  to: string,
  values: { key: string; title: string; text: string },
  link: string,
  context: MailContext,
): MailContent => toGuest(to, context.messages.mail.guestComment, values, link, context)

/** Courriel d'un changement de statut d'un ticket partagé : la clé, le titre et le nom du nouveau statut. */
export const guestStatusMail = (
  to: string,
  values: { key: string; title: string; status: string },
  link: string,
  context: MailContext,
): MailContent => toGuest(to, context.messages.mail.guestStatus, values, link, context)

/** Un événement d'un résumé : une ligne de texte et, quand il existe, le lien qui l'ouvre. */
export type DigestLine = { text: string; link: string }

/** Résumé quotidien : ce qui s'est passé depuis le précédent, un événement par ligne. */
export const digestMail = (
  to: string,
  lines: readonly DigestLine[],
  context: MailContext,
): MailContent =>
  compose(
    to,
    {
      subject: context.messages.mail.digest.subject,
      body: [context.messages.mail.digest.intro, ''],
    },
    { instance: context.instanceName },
    context,
    { footer: true, extra: lines.flatMap((line) => [`- ${line.text}`, `  ${line.link}`]) },
  )
