/*
 * Disposition des blocs de l'accueil, enregistrée avec le compte : deux colonnes de références de blocs, chaque bloc
 * intégré au plus une fois, les blocs de filtre enregistré bornés. L'écriture est jugée strictement ; la lecture est
 * tolérante : un type inconnu, un doublon ou une forme abîmée sont écartés, jamais une erreur.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

/** Blocs intégrés de l'accueil. Un bloc ajouté plus tard reste masqué tant que la personne ne l'ajoute pas. */
export const HOME_BLOCK_TYPES = [
  'assigned',
  'activity',
  'notifications',
  'watched',
  'sprints',
  'pages',
  'recents',
  'due',
] as const

export type HomeBlockType = (typeof HOME_BLOCK_TYPES)[number]

/** Blocs de filtre enregistré qu'une disposition porte au plus, et que l'accueil évalue au plus. */
export const HOME_FILTER_BLOCKS_MAX = 6

/** Références qu'une colonne porte au plus : tous les blocs intégrés et tous les blocs de filtre. */
const COLUMN_MAX = HOME_BLOCK_TYPES.length + HOME_FILTER_BLOCKS_MAX

export const homeBlockRefSchema = z.union([
  z.object({ type: z.enum(HOME_BLOCK_TYPES) }).strict(),
  z.object({ type: z.literal('filter'), filterId: z.uuid() }).strict(),
])

export type HomeBlockRef = z.infer<typeof homeBlockRefSchema>

/** Identité d'une référence dans une disposition : le type, ou le filtre pour un bloc de filtre. */
export const homeBlockKey = (ref: HomeBlockRef): string =>
  ref.type === 'filter' ? `filter:${ref.filterId}` : ref.type

export const homeLayoutSchema = z
  .object({
    v: z.literal(1),
    columns: z.tuple([
      z.array(homeBlockRefSchema).max(COLUMN_MAX),
      z.array(homeBlockRefSchema).max(COLUMN_MAX),
    ]),
  })
  .strict()
  .superRefine((layout, context) => {
    const refs = layout.columns.flat()
    if (new Set(refs.map(homeBlockKey)).size !== refs.length) {
      context.addIssue({ code: 'custom', message: 'duplicate_block' })
    }
    if (refs.filter((ref) => ref.type === 'filter').length > HOME_FILTER_BLOCKS_MAX) {
      context.addIssue({ code: 'custom', message: 'too_many_filters' })
    }
  })

export type HomeLayout = z.infer<typeof homeLayoutSchema>

/** La disposition d'un compte qui n'a rien choisi : celle de l'accueil d'origine. */
export const DEFAULT_HOME_LAYOUT: HomeLayout = {
  v: 1,
  columns: [
    [{ type: 'assigned' }, { type: 'activity' }],
    [
      { type: 'notifications' },
      { type: 'watched' },
      { type: 'sprints' },
      { type: 'pages' },
      { type: 'recents' },
    ],
  ],
}

/**
 * Lecture tolérante d'une disposition enregistrée : `null` ou une forme inconnue donnent la disposition d'origine ;
 * une référence inconnue, en double ou au-delà de la borne des filtres est écartée.
 */
export const readHomeLayout = (raw: unknown): HomeLayout => {
  const shape = z
    .object({ v: z.literal(1), columns: z.tuple([z.array(z.unknown()), z.array(z.unknown())]) })
    .safeParse(raw)
  if (!shape.success) {
    return DEFAULT_HOME_LAYOUT
  }
  const seen = new Set<string>()
  let filters = 0
  const keep = (entries: unknown[]): HomeBlockRef[] =>
    entries.flatMap((entry) => {
      const ref = homeBlockRefSchema.safeParse(entry)
      if (!ref.success || seen.has(homeBlockKey(ref.data))) {
        return []
      }
      if (ref.data.type === 'filter' && (filters += 1) > HOME_FILTER_BLOCKS_MAX) {
        return []
      }
      seen.add(homeBlockKey(ref.data))

      return [ref.data]
    })

  return { v: 1, columns: [keep(shape.data.columns[0]), keep(shape.data.columns[1])] }
}
