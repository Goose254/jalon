/*
 * Lecture d'un message brut par mailparser, réglé pour ne rien produire d'actif : pas de conversion du HTML (faite
 * ailleurs, sans rien charger), pas de liens, pas de message joint déplié. Un message illisible donne `null`, jamais
 * une erreur.
 */

// -- Imports bibliothèques --
import { parseAddressHeader, simpleParser } from 'mailparser'
import type { AddressObject, EmailAddress } from 'mailparser'

// -- Imports internes --
import type { RawHeaderLine } from './auth-results.js'

/** Parties d'un message au plus : au-delà, il est illisible. */
const MAX_PARTS = 100

export type InboundAttachment = {
  /** Nom déclaré par le message, à nettoyer avant tout usage. */
  fileName: string
  content: Buffer
  /** Image incorporée au HTML (`cid:`), et non une pièce jointe. */
  related: boolean
}

export type InboundMessage = {
  headerLines: RawHeaderLine[]
  messageId: string | null
  /** Toutes les adresses des en-têtes `From`, chaîne vide pour un groupe : il n'en faut qu'une. */
  from: string[]
  /**
   * L'expéditeur, en minuscules : l'unique adresse de l'unique en-tête `From`, quand la lecture stricte de l'en-tête
   * brut et celle de mailparser donnent la même ; `null` sinon.
   */
  sender: string | null
  /** Valeur brute de l'en-tête `Date`, pour reconnaître un message sans `Message-ID`. */
  date: string | null
  /** Destinataires (`To`, `Cc`) et adresses de remise posées par le serveur (`Delivered-To`, `X-Original-To`). */
  recipients: string[]
  subject: string | undefined
  text: string | undefined
  html: string | false | undefined
  attachments: InboundAttachment[]
}

const valuesOf = (lines: readonly RawHeaderLine[], key: string): string[] =>
  lines
    .filter((entry) => entry.key === key)
    .map((entry) => entry.line.slice(entry.line.indexOf(':') + 1))

const addresses = (parsed: AddressObject, keepGroups: boolean): string[] =>
  parsed.value.flatMap((entry: EmailAddress): string[] =>
    entry.group !== undefined
      ? keepGroups
        ? ['']
        : entry.group.flatMap((member) => (member.address === undefined ? [] : [member.address]))
      : [entry.address ?? ''],
  )

/** Une adresse sans guillemets, commentaire, mot encodé ni caractère hors ASCII, et un domaine en lettres, chiffres et tirets. */
const ADDR_SPEC =
  /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/

/**
 * Lecture stricte d'un en-tête `From` brut : `adresse` seule, ou `nom <adresse>` avec un seul chevron de chaque côté.
 * Rend l'adresse en minuscules, ou `null` dès qu'elle sort de la forme la plus simple.
 */
export const strictAddress = (raw: string): string | null => {
  const value = raw.replace(/\r?\n[ \t]/g, ' ').trim()
  const opens = value.split('<').length - 1
  const closes = value.split('>').length - 1
  let address: string
  if (opens === 0 && closes === 0) {
    address = value
  } else if (opens === 1 && closes === 1 && value.endsWith('>')) {
    address = value.slice(value.indexOf('<') + 1, -1).trim()
  } else {
    return null
  }

  return ADDR_SPEC.test(address) && !address.includes('=?') ? address.toLowerCase() : null
}

const senderOf = (rawFrom: readonly string[], decoded: readonly string[]): string | null => {
  if (rawFrom.length !== 1 || decoded.length !== 1) {
    return null
  }
  const strict = strictAddress(rawFrom[0] ?? '')

  return strict !== null && strict === (decoded[0] ?? '').toLowerCase() ? strict : null
}

/** Lit le message ; `null` quand il ne se lit pas. */
export const parseMessage = async (source: Buffer): Promise<InboundMessage | null> => {
  try {
    const parsed = await simpleParser(source, {
      skipHtmlToText: true,
      skipImageLinks: true,
      skipTextToHtml: true,
      skipTextLinks: true,
      keepCidLinks: true,
      ignoreEmbedded: true,
      checksumAlgo: false,
      maxChildNodes: MAX_PARTS,
    })
    const headerLines = parsed.headerLines.map((entry) => ({ key: entry.key, line: entry.line }))
    const recipientValues = ['to', 'cc', 'delivered-to', 'x-original-to'].flatMap((key) =>
      valuesOf(headerLines, key),
    )

    const rawFrom = valuesOf(headerLines, 'from')
    const from = rawFrom.flatMap((value) =>
      addresses(parseAddressHeader(value, { decodePunycode: false }), true),
    )

    return {
      headerLines,
      messageId: parsed.messageId ?? null,
      from,
      sender: senderOf(rawFrom, from),
      date: valuesOf(headerLines, 'date')[0]?.trim() ?? null,
      recipients: recipientValues.flatMap((value) =>
        addresses(parseAddressHeader(value, { decodePunycode: false, flatten: true }), false),
      ),
      subject: parsed.subject,
      text: parsed.text,
      html: parsed.html,
      attachments: parsed.attachments.map((attachment) => ({
        fileName: attachment.filename ?? '',
        content: attachment.content,
        related: attachment.related === true,
      })),
    }
  } catch {
    return null
  }
}
