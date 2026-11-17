// -- Imports bibliothèques --
import { pageDocumentSchema } from '@jalon/editor'
import { z } from 'zod'

// -- Imports internes --
import type { PagePlacement } from './page.types.js'
import { atMostOnePlacement, placementFields, placementOf } from '../planning/rank/rank.schemas.js'

const title = z.string().trim().min(1).max(200)

/**
 * Créer une page : son titre, son parent (la racine par défaut), son contenu (vide par défaut) et, au choix, sa place
 * parmi ses sœurs (en dernier par défaut).
 */
export const createPageBody = z
  .object({
    title,
    parentId: z.uuid().nullable().optional(),
    content: pageDocumentSchema.optional(),
    ...placementFields,
  })
  .strict()
  .refine(atMostOnePlacement)

/** Remplacer le contenu d'une page ; `baseUpdatedAt` (la date lue avec la page) refuse l'écriture si la page a changé depuis. */
export const writeContentBody = z
  .object({
    content: pageDocumentSchema,
    baseUpdatedAt: z.iso.datetime({ offset: true }).optional(),
  })
  .strict()

export const renamePageBody = z.object({ title }).strict()

/** Déplacer une page : son nouveau parent (`null` pour la racine), sa place, et l'accord de lever les restrictions héritées. */
export const movePageBody = z
  .object({
    parentId: z.uuid().nullable(),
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
