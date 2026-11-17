// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'

/** Un nœud ADF lu sans présumer de sa forme : tout champ est optionnel et d'un type à vérifier. */
export type AdfNode = {
  type?: unknown
  text?: unknown
  attrs?: unknown
  marks?: unknown
  content?: unknown
}

/** Ce que la conversion a besoin de savoir de l'import en cours. */
export type AdfContext = {
  /** L'utilisateur Jalon d'un compte Jira, ou `null` quand le compte n'est pas relié. */
  mapUser: (accountId: string) => { userId: string } | null
  /** Clés des projets importés : un lien vers un de leurs tickets devient une référence. */
  projectKeys: ReadonlySet<string>
  /** Origine du site Jira, pour reconnaître ses adresses `/browse/CLE-12`. */
  siteOrigin: string
}

/** Compte des nœuds sans équivalent, par type. */
export type Tally = Record<string, number>

export type AdfResult = {
  document: Document | null
  unsupported: Tally
  /** Vrai quand le contenu a été raccourci ou aplati pour tenir dans les bornes d'un document. */
  truncated: boolean
}

export const asNode = (value: unknown): AdfNode | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as AdfNode) : null

export const attrsOf = (node: AdfNode): Record<string, unknown> =>
  typeof node.attrs === 'object' && node.attrs !== null
    ? (node.attrs as Record<string, unknown>)
    : {}

export const childrenOf = (node: AdfNode): unknown[] =>
  Array.isArray(node.content) ? (node.content as unknown[]) : []

export const typeOf = (node: AdfNode): string => (typeof node.type === 'string' ? node.type : '')

export const count = (tally: Tally, type: string): void => {
  const key = type === '' ? 'unknown' : type
  tally[key] = (tally[key] ?? 0) + 1
}
