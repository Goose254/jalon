/*
 * Les nœuds qu'une page ajoute à ceux d'un ticket. Les attributs reprennent ceux que produit l'éditeur (les
 * valeurs par défaut de Tiptap comprises) ; une image ne porte jamais d'adresse, seulement l'identifiant d'une
 * pièce jointe.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import {
  CELL_SPAN_MAX,
  COLUMN_WIDTH_MAX,
  IMAGE_ALT_MAX_LENGTH,
  IMAGE_WIDTH_MAX,
  TABLE_MAX_COLUMNS,
  TABLE_MAX_ROWS,
} from './limits.js'
import { CALLOUT_KINDS } from './names.js'

type Member = z.ZodObject

/** Nœuds en ligne propres aux pages. */
export const pageInlineSchemas = (): Member[] => [
  z.strictObject({
    type: z.literal('pageRef'),
    attrs: z.strictObject({ pageId: z.uuid() }),
  }),
]

const cellAttrs = z
  .strictObject({
    colspan: z.number().int().min(1).max(CELL_SPAN_MAX).optional(),
    rowspan: z.number().int().min(1).max(CELL_SPAN_MAX).optional(),
    colwidth: z
      .array(z.number().int().min(1).max(COLUMN_WIDTH_MAX))
      .max(TABLE_MAX_COLUMNS)
      .nullable()
      .optional(),
  })
  .optional()

/** Blocs propres aux pages ; `block` désigne le schéma récursif d'un bloc, pour les contenus imbriqués. */
export const pageBlockSchemas = (block: z.ZodType<unknown>): Member[] => {
  const cell = (type: 'tableCell' | 'tableHeader'): Member =>
    z.strictObject({
      type: z.literal(type),
      attrs: cellAttrs,
      content: z.array(block).min(1),
    })
  const row = z.strictObject({
    type: z.literal('tableRow'),
    content: z
      .array(z.discriminatedUnion('type', [cell('tableCell'), cell('tableHeader')]))
      .min(1)
      .max(TABLE_MAX_COLUMNS),
  })

  return [
    z.strictObject({
      type: z.literal('table'),
      content: z.array(row).min(1).max(TABLE_MAX_ROWS),
    }),
    z.strictObject({
      type: z.literal('image'),
      attrs: z.strictObject({
        attachmentId: z.uuid(),
        alt: z.string().max(IMAGE_ALT_MAX_LENGTH).nullable().optional(),
        width: z.number().int().min(1).max(IMAGE_WIDTH_MAX).nullable().optional(),
      }),
    }),
    z.strictObject({
      type: z.literal('callout'),
      attrs: z.strictObject({ kind: z.enum(CALLOUT_KINDS).optional() }).optional(),
      content: z.array(block).min(1),
    }),
  ]
}
