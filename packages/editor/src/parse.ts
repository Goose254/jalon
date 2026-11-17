/*
 * La validation d'un document : stricte, elle refuse sans réparer. Les bornes (profondeur, nombre de nœuds, taille)
 * sont contrôlées par un parcours itératif avant tout parcours récursif du schéma, pour qu'une entrée hostile ne
 * puisse ni épuiser la pile ni la mémoire.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import {
  DOCUMENT_MAX_DEPTH,
  DOCUMENT_MAX_NODES,
  DOCUMENT_MAX_SIZE,
  MARKS_MAX,
  PAGE_DOCUMENT_MAX_DEPTH,
  PAGE_DOCUMENT_MAX_NODES,
  PAGE_DOCUMENT_MAX_SIZE,
} from './limits.js'
import { isSafeHref } from './link.js'
import { MARK_TYPES, NODE_TYPES, PAGE_NODE_TYPES } from './names.js'
import type { PageDocument } from './page-types.js'
import { documentStructure, pageDocumentStructure } from './schema.js'
import type { Document } from './types.js'

/** Motif d'un refus : stable, sans écho de la valeur reçue. */
export type DocumentFailure =
  | 'not_a_document'
  | 'unknown_node'
  | 'unknown_mark'
  | 'unknown_attribute'
  | 'bad_link'
  | 'too_deep'
  | 'too_many_nodes'
  | 'too_large'
  | 'invalid'

export type ParseOutcome<D> = { ok: true; document: D } | { ok: false; reason: DocumentFailure }

export type ParseResult = ParseOutcome<Document>

export type PageParseResult = ParseOutcome<PageDocument>

/** Ce qui distingue un document d'un autre : les types de nœuds admis, les bornes et la structure. */
type Profile<D> = {
  nodeTypes: ReadonlySet<string>
  maxDepth: number
  maxNodes: number
  maxSize: number
  structure: z.ZodType<D>
}

type Raw = Record<string, unknown>

/** Un objet simple (littéral ou JSON analysé) : ni tableau, ni instance de classe, ni objet exotique. */
const isRaw = (value: unknown): value is Raw => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const prototype: unknown = Object.getPrototypeOf(value)

  return prototype === Object.prototype || prototype === null
}

/** Les marques d'un nœud : types connus, adresses de lien sûres. */
const markFailure = (marks: unknown): DocumentFailure | null => {
  if (!Array.isArray(marks) || marks.length > MARKS_MAX) {
    return 'invalid'
  }
  for (const mark of marks as unknown[]) {
    if (!isRaw(mark) || typeof mark['type'] !== 'string' || !MARK_TYPES.has(mark['type'])) {
      return 'unknown_mark'
    }
    if (mark['type'] === 'link') {
      const attrs = mark['attrs']
      if (!isRaw(attrs) || !isSafeHref(attrs['href'])) {
        return 'bad_link'
      }
    }
  }

  return null
}

/** Parcours itératif du contenu : bornes, types de nœuds et de marques connus. */
const scan = (input: unknown, profile: Profile<unknown>): DocumentFailure | null => {
  if (!isRaw(input) || input['type'] !== 'doc' || !Array.isArray(input['content'])) {
    return 'not_a_document'
  }
  const stack: { node: Raw; depth: number }[] = [{ node: input, depth: 0 }]
  let count = 0
  for (let entry = stack.pop(); entry !== undefined; entry = stack.pop()) {
    const { node, depth } = entry
    count += 1
    if (count > profile.maxNodes) {
      return 'too_many_nodes'
    }
    if (depth > profile.maxDepth) {
      return 'too_deep'
    }
    if (depth > 0 && (typeof node['type'] !== 'string' || !profile.nodeTypes.has(node['type']))) {
      return 'unknown_node'
    }
    if (node['marks'] !== undefined) {
      const failure = markFailure(node['marks'])
      if (failure !== null) {
        return failure
      }
    }
    const content = node['content']
    if (content === undefined) {
      continue
    }
    if (!Array.isArray(content)) {
      return 'invalid'
    }
    if (count + content.length > profile.maxNodes) {
      return 'too_many_nodes'
    }
    for (const child of content as unknown[]) {
      if (!isRaw(child)) {
        return 'invalid'
      }
      stack.push({ node: child, depth: depth + 1 })
    }
  }

  return null
}

/** Taille du JSON sérialisé ; une entrée qui ne se sérialise pas (cycle, grand entier) est invalide. */
const serialisedSize = (input: unknown): number | null => {
  try {
    return JSON.stringify(input).length
  } catch {
    return null
  }
}

const createParser =
  <D>(profile: Profile<D>) =>
  (input: unknown): ParseOutcome<D> => {
    const failure = scan(input, profile)
    if (failure !== null) {
      return { ok: false, reason: failure }
    }
    const size = serialisedSize(input)
    if (size === null) {
      return { ok: false, reason: 'invalid' }
    }
    if (size > profile.maxSize) {
      return { ok: false, reason: 'too_large' }
    }
    const result = profile.structure.safeParse(input)
    if (result.success) {
      return { ok: true, document: result.data }
    }

    return {
      ok: false,
      reason: result.error.issues.some((issue) => issue.code === 'unrecognized_keys')
        ? 'unknown_attribute'
        : 'invalid',
    }
  }

/**
 * Valide un document de ticket. Un type de nœud ou de marque inconnu, un attribut inconnu, un lien hors `http:`,
 * `https:` et `mailto:`, une imbrication de plus de 12 niveaux, plus de 5 000 nœuds ou plus de 60 000 caractères
 * sérialisés sont refusés avec leur motif, comme tout nœud propre aux pages. Le document rendu est une copie : rien
 * de l'entrée n'y survit hors schéma.
 */
export const parseDocument: (input: unknown) => ParseResult = createParser({
  nodeTypes: NODE_TYPES,
  maxDepth: DOCUMENT_MAX_DEPTH,
  maxNodes: DOCUMENT_MAX_NODES,
  maxSize: DOCUMENT_MAX_SIZE,
  structure: documentStructure,
})

/** Valide un document de page : mêmes règles, avec les tableaux, les images, les encadrés et les références de page, et des bornes plus larges. */
export const parsePageDocument: (input: unknown) => PageParseResult = createParser({
  nodeTypes: PAGE_NODE_TYPES,
  maxDepth: PAGE_DOCUMENT_MAX_DEPTH,
  maxNodes: PAGE_DOCUMENT_MAX_NODES,
  maxSize: PAGE_DOCUMENT_MAX_SIZE,
  structure: pageDocumentStructure,
})

const bodySchema = <D>(parse: (input: unknown) => ParseOutcome<D>): z.ZodType<D, unknown> =>
  z.unknown().transform((value, context) => {
    const result = parse(value)
    if (!result.ok) {
      context.addIssue({ code: 'custom', message: result.reason })

      return z.NEVER
    }

    return result.document
  })

/** Schéma Zod pour un corps de requête : accepte ce que `parseDocument` accepte, refuse le reste. */
export const documentSchema: z.ZodType<Document, unknown> = bodySchema(parseDocument)

/** Schéma Zod pour un corps de requête : accepte ce que `parsePageDocument` accepte, refuse le reste. */
export const pageDocumentSchema: z.ZodType<PageDocument, unknown> = bodySchema(parsePageDocument)
