/*
 * Le schéma Zod d'un document. Chaque objet est strict : un attribut inconnu est un refus, jamais une valeur
 * ignorée. Le schéma ne contrôle pas les bornes de taille ni de profondeur, que `parseDocument` vérifie avant lui.
 */

// -- Imports bibliothèques --
import { parseIssueKey } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { MARKS_MAX } from './limits.js'
import { isSafeHref } from './link.js'
import type { BlockNode, Document, InlineNode, Mark } from './types.js'

const markSchema: z.ZodType<Mark> = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('bold') }),
  z.strictObject({ type: z.literal('italic') }),
  z.strictObject({ type: z.literal('strike') }),
  z.strictObject({ type: z.literal('code') }),
  z.strictObject({
    type: z.literal('link'),
    attrs: z.strictObject({
      href: z.string().refine(isSafeHref),
      target: z.enum(['_blank', '_self']).nullable().optional(),
      rel: z.string().max(100).nullable().optional(),
      class: z.null().optional(),
    }),
  }),
])

/** Une marque par type au plus. */
const marksSchema = z
  .array(markSchema)
  .max(MARKS_MAX)
  .refine((marks) => new Set(marks.map((mark) => mark.type)).size === marks.length)

const text = z.string().min(1)

const inlineSchema: z.ZodType<InlineNode> = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('text'), text, marks: marksSchema.optional() }),
  z.strictObject({ type: z.literal('hardBreak') }),
  z.strictObject({
    type: z.literal('mention'),
    attrs: z.strictObject({ userId: z.uuid(), label: z.string().min(1).max(200) }),
  }),
  z.strictObject({
    type: z.literal('issueRef'),
    attrs: z.strictObject({ key: z.string().refine((key) => parseIssueKey(key) !== null) }),
  }),
])

const paragraph = z.strictObject({
  type: z.literal('paragraph'),
  content: z.array(inlineSchema).optional(),
})

const heading = z.strictObject({
  type: z.literal('heading'),
  attrs: z.strictObject({ level: z.union([z.literal(1), z.literal(2), z.literal(3)]) }),
  content: z.array(inlineSchema).optional(),
})

const codeBlock = z.strictObject({
  type: z.literal('codeBlock'),
  attrs: z
    .strictObject({
      language: z
        .string()
        .regex(/^[A-Za-z0-9#+_.-]{1,30}$/)
        .nullable()
        .optional(),
    })
    .optional(),
  content: z.array(z.strictObject({ type: z.literal('text'), text })).optional(),
})

const horizontalRule = z.strictObject({ type: z.literal('horizontalRule') })

// Récursion : `blockSchema` est défini en premier, ses membres se résolvent au premier appel.
const blockSchema: z.ZodType<BlockNode> = z.lazy(() =>
  z.discriminatedUnion('type', [
    paragraph,
    heading,
    bulletList,
    orderedList,
    taskList,
    blockquote,
    codeBlock,
    horizontalRule,
  ]),
)

const listItem = z.strictObject({
  type: z.literal('listItem'),
  content: z.tuple([paragraph], blockSchema),
})

const taskItem = z.strictObject({
  type: z.literal('taskItem'),
  attrs: z.strictObject({ checked: z.boolean().optional() }).optional(),
  content: z.tuple([paragraph], blockSchema),
})

const bulletList = z.strictObject({
  type: z.literal('bulletList'),
  content: z.array(listItem).min(1),
})

const orderedList = z.strictObject({
  type: z.literal('orderedList'),
  attrs: z
    .strictObject({
      start: z.number().int().min(1).max(999_999).optional(),
      type: z.enum(['1', 'a', 'A', 'i', 'I']).nullable().optional(),
    })
    .optional(),
  content: z.array(listItem).min(1),
})

const taskList = z.strictObject({
  type: z.literal('taskList'),
  content: z.array(taskItem).min(1),
})

const blockquote = z.strictObject({
  type: z.literal('blockquote'),
  content: z.array(blockSchema).min(1),
})

/** Structure d'un document : les types, les attributs et les contenus admis, sans les bornes de taille. */
export const documentStructure: z.ZodType<Document> = z.strictObject({
  type: z.literal('doc'),
  content: z.array(blockSchema),
})
