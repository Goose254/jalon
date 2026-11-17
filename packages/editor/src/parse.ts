/*
 * La validation d'un document : stricte, elle refuse sans réparer. Les bornes (profondeur, nombre de nœuds, taille)
 * sont contrôlées par un parcours itératif avant tout parcours récursif du schéma, pour qu'une entrée hostile ne
 * puisse ni épuiser la pile ni la mémoire.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { DOCUMENT_MAX_DEPTH, DOCUMENT_MAX_NODES, DOCUMENT_MAX_SIZE, MARKS_MAX } from './limits.js'
import { isSafeHref } from './link.js'
import { MARK_TYPES, NODE_TYPES } from './names.js'
import { documentStructure } from './schema.js'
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

export type ParseResult = { ok: true; document: Document } | { ok: false; reason: DocumentFailure }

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
const scan = (input: unknown): DocumentFailure | null => {
  if (!isRaw(input) || input['type'] !== 'doc' || !Array.isArray(input['content'])) {
    return 'not_a_document'
  }
  const stack: { node: Raw; depth: number }[] = [{ node: input, depth: 0 }]
  let count = 0
  for (let entry = stack.pop(); entry !== undefined; entry = stack.pop()) {
    const { node, depth } = entry
    count += 1
    if (count > DOCUMENT_MAX_NODES) {
      return 'too_many_nodes'
    }
    if (depth > DOCUMENT_MAX_DEPTH) {
      return 'too_deep'
    }
    if (depth > 0 && (typeof node['type'] !== 'string' || !NODE_TYPES.has(node['type']))) {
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
    if (count + content.length > DOCUMENT_MAX_NODES) {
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

/**
 * Valide un document. Un type de nœud ou de marque inconnu, un attribut inconnu, un lien hors `http:`, `https:` et
 * `mailto:`, une imbrication de plus de 12 niveaux, plus de 5 000 nœuds ou plus de 60 000 caractères sérialisés sont
 * refusés avec leur motif. Le document rendu est une copie : rien de l'entrée n'y survit hors schéma.
 */
export const parseDocument = (input: unknown): ParseResult => {
  const failure = scan(input)
  if (failure !== null) {
    return { ok: false, reason: failure }
  }
  const size = serialisedSize(input)
  if (size === null) {
    return { ok: false, reason: 'invalid' }
  }
  if (size > DOCUMENT_MAX_SIZE) {
    return { ok: false, reason: 'too_large' }
  }
  const result = documentStructure.safeParse(input)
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

/** Schéma Zod pour un corps de requête : accepte ce que `parseDocument` accepte, refuse le reste. */
export const documentSchema: z.ZodType<Document, unknown> = z
  .unknown()
  .transform((value, context) => {
    const result = parseDocument(value)
    if (!result.ok) {
      context.addIssue({ code: 'custom', message: result.reason })

      return z.NEVER
    }

    return result.document
  })
