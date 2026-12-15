/*
 * Les schémas Zod d'un document de ticket et d'un document de page. Chaque objet est strict : un attribut inconnu
 * est un refus, jamais une valeur ignorée. Les deux partagent leurs briques ; la page y ajoute ses nœuds. Le schéma
 * ne contrôle pas les bornes de taille ni de profondeur, que `parseDocument` vérifie avant lui.
 */

// -- Imports bibliothèques --
import { containsNul, parseIssueKey } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { LINK_REL, LINK_TARGET, MARKS_MAX } from './limits.js'
import { isSafeHref } from './link.js'
import { pageBlockSchemas } from './page-schema.js'
import type { PageDocument } from './page-types.js'
import type { Document, Mark } from './types.js'

type Member = z.ZodObject
type Members = [Member, ...Member[]]

const markSchema: z.ZodType<Mark> = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('bold') }),
  z.strictObject({ type: z.literal('italic') }),
  z.strictObject({ type: z.literal('strike') }),
  z.strictObject({ type: z.literal('code') }),
  z.strictObject({
    type: z.literal('link'),
    // `target` et `rel` sont lus pour que les anciens documents restent valides, mais jamais conservés : la copie validée
    // porte toujours les valeurs imposées.
    attrs: z
      .strictObject({
        href: z.string().refine(isSafeHref),
        target: z.enum(['_blank', '_self']).nullable().optional(),
        rel: z.string().max(100).nullable().optional(),
        class: z.null().optional(),
      })
      .transform(({ href }) => ({ href, target: LINK_TARGET, rel: LINK_REL }) as const),
  }),
])

/** Une marque par type au plus. */
const marksSchema = z
  .array(markSchema)
  .max(MARKS_MAX)
  .refine((marks) => new Set(marks.map((mark) => mark.type)).size === marks.length)

// Le caractère nul n'entre pas dans un JSON de PostgreSQL : un document qui en porte est refusé à l'entrée.
const text = z
  .string()
  .min(1)
  .refine((value) => !containsNul(value))

const inlineMembers: Member[] = [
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
  z.strictObject({
    type: z.literal('pageRef'),
    attrs: z.strictObject({ pageId: z.uuid() }),
  }),
]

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

/**
 * Structure complète d'un document. Avec `page`, les blocs propres aux pages (tableaux, images, encadrés)
 * s'ajoutent ; sans, la structure est celle d'un ticket et refuse ces blocs.
 */
const createStructure = (page: boolean): z.ZodType<unknown> => {
  const inline = z.discriminatedUnion('type', inlineMembers as Members)
  const paragraph = z.strictObject({
    type: z.literal('paragraph'),
    content: z.array(inline).optional(),
  })
  const heading = z.strictObject({
    type: z.literal('heading'),
    attrs: z.strictObject({ level: z.union([z.literal(1), z.literal(2), z.literal(3)]) }),
    content: z.array(inline).optional(),
  })

  // Récursion : `block` est défini en premier, ses membres se résolvent au premier appel.
  const block: z.ZodType<unknown> = z.lazy(() => z.discriminatedUnion('type', members as Members))

  const listItem = z.strictObject({
    type: z.literal('listItem'),
    content: z.tuple([paragraph], block),
  })
  const taskItem = z.strictObject({
    type: z.literal('taskItem'),
    attrs: z.strictObject({ checked: z.boolean().optional() }).optional(),
    content: z.tuple([paragraph], block),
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
    content: z.array(block).min(1),
  })

  const members: Member[] = [
    paragraph,
    heading,
    bulletList,
    orderedList,
    taskList,
    blockquote,
    codeBlock,
    horizontalRule,
    ...(page ? pageBlockSchemas(block) : []),
  ]

  return z.strictObject({ type: z.literal('doc'), content: z.array(block) })
}

/** Structure d'un document de ticket : les types, les attributs et les contenus admis, sans les bornes de taille. */
export const documentStructure = createStructure(false) as unknown as z.ZodType<Document>

/** Structure d'un document de page : celle d'un ticket, plus tableaux, images et encadrés. */
export const pageDocumentStructure = createStructure(true) as unknown as z.ZodType<PageDocument>
