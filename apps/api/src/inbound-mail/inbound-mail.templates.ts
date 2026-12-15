/*
 * Courriels du courriel entrant, toujours adressés au compte authentifié qui a écrit, jamais à l'adresse d'un message
 * reçu : la confirmation d'un ticket créé et l'explication courte d'un refus.
 */

// -- Imports internes --
import { fill } from '../i18n/messages.js'
import type { MailContent, MailContext } from '../mail/mail.types.js'

/** Motifs de refus qui valent une explication à un compte connu. */
export const EXPLAINED_REFUSALS = [
  'no_permission',
  'project_disabled',
  'unknown_token',
  'token_invalid',
  'token_expired',
  'issue_missing',
  'issue_archived',
  'too_large',
  'empty_body',
] as const

export type ExplainedRefusal = (typeof EXPLAINED_REFUSALS)[number]

const AUTO_REPLY = { 'Auto-Submitted': 'auto-replied' }

/** Confirmation d'un ticket créé, avec les pièces jointes qui n'ont pas pu y être ajoutées. */
export const ticketCreatedMail = (
  to: string,
  issue: { key: string; title: string },
  link: string,
  refused: readonly string[],
  context: MailContext,
): MailContent => {
  const text = context.messages.inbound.created
  const values = { key: issue.key, title: issue.title, link }

  return {
    to,
    subject: fill(text.subject, values),
    text: [
      context.messages.mail.greeting,
      '',
      ...text.body.map((line) => fill(line, values)),
      ...(refused.length === 0
        ? []
        : ['', fill(context.messages.inbound.refusedAttachments, { names: refused.join(', ') })]),
    ].join('\n'),
    headers: AUTO_REPLY,
  }
}

/** Explication neutre d'un message refusé. */
export const messageRefusedMail = (
  to: string,
  reason: ExplainedRefusal,
  link: string,
  context: MailContext,
): MailContent => {
  const text = context.messages.inbound.refused
  const values = {
    instance: context.instanceName,
    reason: context.messages.inbound.reasons[reason],
    link,
  }

  return {
    to,
    subject: fill(text.subject, values),
    text: [context.messages.mail.greeting, '', ...text.body.map((line) => fill(line, values))].join(
      '\n',
    ),
    headers: AUTO_REPLY,
  }
}
