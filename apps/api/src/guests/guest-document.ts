/*
 * Rendu d'un document riche pour un invité. Le document passe d'abord par l'analyseur ordinaire (rien hors schéma n'y
 * survit), puis chaque référence interne devient un libellé neutre dans la langue de l'invité : une mention ne dit pas
 * qui, une référence de ticket ne dit pas lequel (sauf le ticket partagé lui-même), une référence de page ne dit pas
 * laquelle. Un lien vers l'instance (adresse relative, sans schéma, ou dont l'hôte est celui d'une origine de
 * l'instance) perd son adresse et ne garde que son texte visible ; un lien externe reste un lien.
 */

// -- Imports bibliothèques --
import { parseDocument, parsePageDocument } from '@jalon/editor'
import type { Document, PageDocument } from '@jalon/editor'
import type { GuestDocument } from '@jalon/shared'

// -- Imports internes --
import type { Messages } from '../i18n/messages.js'

/**
 * Ce que le rendu doit savoir : les origines publiques de l'instance, les libellés neutres dans la langue de l'invité,
 * et la clé du ticket partagé (seule référence de ticket qui garde sa clé ; `null` pour une page).
 */
export type GuestRenderOptions = {
  appOrigins: readonly string[]
  labels: { member: string; ticket: string; page: string }
  ownKey: string | null
}

/** Les options d'un rendu : l'origine de l'instance, les libellés des messages de l'invité, la clé du ticket partagé. */
export const guestRenderOptions = (
  appOrigin: string,
  messages: Messages,
  ownKey: string | null,
): GuestRenderOptions => ({
  appOrigins: [appOrigin],
  labels: {
    member: messages.guest.memberReference,
    ticket: messages.guest.ticketReference,
    page: messages.guest.pageReference,
  },
  ownKey,
})

type Mark = { type: string; attrs?: { href?: unknown } }

type Node = {
  type: string
  text?: string
  marks?: Mark[]
  attrs?: Record<string, unknown>
  content?: Node[]
}

/** Une adresse avec un schéma explicite (`https:`, `mailto:`) ; tout le reste est relatif ou sans schéma. */
const SCHEME = /^[a-z][a-z0-9+.-]*:/i

/** Nom d'hôte comparable : en minuscules, sans point final (le port ne compte jamais). */
export const normalHost = (hostname: string): string => hostname.toLowerCase().replace(/\.+$/, '')

/**
 * Vrai quand l'adresse vise l'instance ou qu'on ne sait pas où elle mène : adresse absente, relative, sans schéma ou
 * illisible, ou dont l'hôte est celui d'une origine de l'instance, quels que soient le schéma, le port, la casse, un
 * point final ou des identifiants avant l'hôte.
 */
export const isInternalHref = (href: unknown, appHosts: ReadonlySet<string>): boolean => {
  if (typeof href !== 'string') {
    return true
  }
  const trimmed = href.trim()
  if (!SCHEME.test(trimmed)) {
    return true
  }
  try {
    const url = new URL(trimmed)
    if (url.hostname === '') {
      return url.protocol !== 'mailto:'
    }

    return appHosts.has(normalHost(url.hostname))
  } catch {
    return true
  }
}

/** Les marques d'un texte : un lien interne disparaît, un lien externe ne garde que son adresse. */
const marksOf = (marks: readonly Mark[], appHosts: ReadonlySet<string>): Mark[] =>
  marks.flatMap((mark) => {
    if (mark.type !== 'link') {
      return [{ type: mark.type }]
    }

    return isInternalHref(mark.attrs?.href, appHosts)
      ? []
      : [{ type: 'link', attrs: { href: mark.attrs?.href } }]
  })

const textNode = (text: string): Node => ({ type: 'text', text })

const sameKey = (key: unknown, ownKey: string | null): boolean =>
  ownKey !== null && typeof key === 'string' && key.toUpperCase() === ownKey.toUpperCase()

type Context = { options: GuestRenderOptions; appHosts: ReadonlySet<string> }

const render = (node: Node, context: Context): Node => {
  const { labels, ownKey } = context.options
  switch (node.type) {
    case 'mention':
      return textNode(labels.member)
    case 'issueRef':
      return textNode(sameKey(node.attrs?.['key'], ownKey) ? (ownKey ?? '') : labels.ticket)
    case 'pageRef':
      return textNode(labels.page)
    case 'text': {
      const marks = marksOf(node.marks ?? [], context.appHosts)

      return marks.length === 0
        ? textNode(node.text ?? '')
        : { type: 'text', text: node.text ?? '', marks }
    }
    default:
      return {
        type: node.type,
        ...(node.attrs === undefined ? {} : { attrs: node.attrs }),
        ...(node.content === undefined
          ? {}
          : { content: node.content.map((child) => render(child, context)) }),
      }
  }
}

const contextOf = (options: GuestRenderOptions): Context => ({
  options,
  appHosts: new Set(options.appOrigins.map((origin) => normalHost(new URL(origin).hostname))),
})

/** Le document d'un ticket pour un invité ; `null` pour un document absent ou invalide. */
export const guestTicketDocument = (
  stored: unknown,
  options: GuestRenderOptions,
): GuestDocument | null => {
  if (stored === null || stored === undefined) {
    return null
  }
  const parsed = parseDocument(stored)
  if (!parsed.ok) {
    return null
  }

  return render(parsed.document as Document & Node, contextOf(options)) as GuestDocument
}

/** Le document d'une page pour un invité ; un document invalide devient un document vide. */
export const guestPageDocument = (stored: unknown, options: GuestRenderOptions): GuestDocument => {
  const parsed = parsePageDocument(stored)
  if (!parsed.ok) {
    return { type: 'doc', content: [] }
  }

  return render(parsed.document as PageDocument & Node, contextOf(options)) as GuestDocument
}

/** Le commentaire d'un invité : son texte, un paragraphe par ligne, sans aucune mise en forme ni référence. */
export const guestCommentDocument = (text: string): Document => ({
  type: 'doc',
  content: text
    .replace(/\r\n?/g, '\n')
    .trim()
    .split('\n')
    .map((line) =>
      line === ''
        ? { type: 'paragraph' }
        : { type: 'paragraph', content: [{ type: 'text', text: line }] },
    ),
})
