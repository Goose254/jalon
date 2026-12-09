// -- Imports bibliothèques --
import { isPlainText, pageDocumentSchema } from '@jalon/editor'
import { MARKDOWN_MAX_LENGTH } from '@jalon/editor/from-markdown'
import { PAGE_ICON_COLORS, PAGE_ICONS, PAGE_KINDS } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { PagePlacement } from './page.types.js'
import { atMostOnePlacement, placementFields, placementOf } from '../planning/rank/rank.schemas.js'

const title = z.string().trim().min(1).max(200)
const kind = z.enum(PAGE_KINDS)
const icon = z.enum(PAGE_ICONS)
const iconColor = z.enum(PAGE_ICON_COLORS)

const createPageFields = {
  title,
  kind: kind.optional(),
  icon: icon.nullable().optional(),
  iconColor: iconColor.nullable().optional(),
  parentId: z.uuid().nullable().optional(),
  content: pageDocumentSchema.optional(),
  ...placementFields,
}

/**
 * Créer une page : son titre, son parent (la racine par défaut), son contenu (vide par défaut) et, au choix, sa place
 * parmi ses sœurs (en dernier par défaut).
 */
export const createPageBody = z
  .object(createPageFields)
  .strict()
  .refine(atMostOnePlacement)
  .refine((body) => body.kind !== 'folder' || body.content === undefined)

/**
 * Créer une page depuis l'interface : en plus, le texte d'un fichier Markdown importé, que le serveur convertit, à la
 * place du contenu. Un texte binaire est refusé.
 */
export const createPageFromWebBody = z
  .object({
    ...createPageFields,
    markdown: z.string().min(1).max(MARKDOWN_MAX_LENGTH).refine(isPlainText).optional(),
  })
  .strict()
  .refine(atMostOnePlacement)
  .refine((body) => body.content === undefined || body.markdown === undefined)
  .refine(
    (body) => body.kind !== 'folder' || (body.content === undefined && body.markdown === undefined),
  )

/** Remplacer le contenu d'une page ; `baseUpdatedAt` (la date lue avec la page) refuse l'écriture si la page a changé depuis. */
export const writeContentBody = z
  .object({
    content: pageDocumentSchema,
    baseUpdatedAt: z.iso.datetime({ offset: true }).optional(),
  })
  .strict()

/** Modifier une page : son titre, son genre, son icône et sa couleur (`null` les efface) ; au moins un champ. */
export const updatePageBody = z
  .object({
    title: title.optional(),
    kind: kind.optional(),
    icon: icon.nullable().optional(),
    iconColor: iconColor.nullable().optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0)

/**
 * Déplacer une page : son nouveau parent (`null` pour la racine), sa place, l'accord de lever les restrictions héritées
 * et, pour la faire changer d'espace, l'espace de destination (le parent en fait partie).
 */
export const movePageBody = z
  .object({
    parentId: z.uuid().nullable(),
    spaceId: z.uuid().optional(),
    ...placementFields,
    releaseInherited: z.boolean().optional(),
  })
  .strict()
  .refine(atMostOnePlacement)

export const archivePageBody = z.object({ withChildren: z.boolean().optional() }).strict()

export const restrictionBody = z
  .object({
    principals: z
      .array(z.object({ type: z.enum(['user', 'group']), id: z.uuid() }).strict())
      .min(1)
      .max(100),
  })
  .strict()

export const restrictionKind = z.enum(['view', 'edit'])

/** La place demandée parmi les sœurs, en dernier quand le corps n'en donne aucune. */
export const placementOfBody = (body: Parameters<typeof placementOf>[0]): PagePlacement =>
  placementOf(body, { at: 'bottom' })

/** L'ordre d'une liste de dossier : la place choisie à la main (par défaut), le titre ou la dernière modification. */
export const LISTING_SORTS = ['manual', 'title', 'updated'] as const

export const listingQuery = z
  .object({ sort: z.enum(LISTING_SORTS), order: z.enum(['asc', 'desc']) })
  .partial()
  .strict()
