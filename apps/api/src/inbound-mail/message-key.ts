/*
 * Empreintes des messages relevés. L'empreinte d'un message ne s'inscrit qu'une fois son expéditeur authentifié et
 * reconnu, et porte son compte : un inconnu ne peut pas réserver d'avance le `Message-ID` d'un membre. Les échecs se
 * comptent à part, par message de la boîte (validité des UID et UID), que le message ait un `Message-ID` ou non.
 */

// -- Imports bibliothèques --
import { createHash } from 'node:crypto'

// -- Imports internes --
import type { InboundMailConfig } from './mailbox.js'
import type { InboundMessage } from './parsed-message.js'

export const sha256 = (value: string | Buffer): string =>
  createHash('sha256').update(value).digest('hex')

const mailboxOf = (config: Pick<InboundMailConfig, 'host' | 'user' | 'folder'>): string =>
  `${config.host.toLowerCase()}|${config.user}|${config.folder}`

/** Le corps tel que téléchargé : ce qui suit les en-têtes, que chaque relais complète par le haut. */
const bodyOf = (source: Buffer): Buffer => {
  const crlf = source.indexOf('\r\n\r\n')
  const lf = source.indexOf('\n\n')

  return crlf !== -1
    ? source.subarray(crlf + 4)
    : lf !== -1
      ? source.subarray(lf + 2)
      : Buffer.alloc(0)
}

/**
 * Empreinte d'un message pour un compte : son `Message-ID`, ou, sans lui, son expéditeur, sa date, l'empreinte de son
 * sujet et celle de son corps. Sans `Message-ID` ni message téléchargé, `null` : la vérification attend le corps.
 */
export const messageKey = (
  config: Pick<InboundMailConfig, 'host' | 'user' | 'folder'>,
  accountId: string,
  message: Pick<InboundMessage, 'messageId' | 'date' | 'subject' | 'sender'>,
  source: Buffer | null,
): string | null => {
  const id = message.messageId?.trim() ?? ''
  if (id !== '') {
    return sha256(`${mailboxOf(config)}|${accountId}|id:${id}`)
  }
  if (source === null) {
    return null
  }

  return sha256(
    [
      mailboxOf(config),
      accountId,
      `from:${message.sender ?? ''}`,
      `date:${message.date ?? ''}`,
      `subject:${sha256(message.subject ?? '')}`,
      `body:${sha256(bodyOf(source))}`,
    ].join('|'),
  )
}

/** Clé des essais d'un message de la boîte, indépendante de son contenu. */
export const attemptKey = (
  config: Pick<InboundMailConfig, 'host' | 'user' | 'folder'>,
  uidValidity: string,
  uid: number,
): string => sha256(`uid|${mailboxOf(config)}|${uidValidity}|${uid}`)
