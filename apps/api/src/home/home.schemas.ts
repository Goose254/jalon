// -- Imports bibliothèques --
import { RECENT_KINDS, homeLayoutSchema } from '@jalon/shared'
import { z } from 'zod'

/** Une ouverture à noter : le genre de la cible et son identifiant. */
export const recordRecentBody = z.object({ kind: z.enum(RECENT_KINDS), id: z.uuid() }).strict()

export type RecordRecentBody = z.infer<typeof recordRecentBody>

/** La disposition à enregistrer, ou `null` pour rétablir celle d'origine. */
export const homeLayoutBody = z.object({ layout: homeLayoutSchema.nullable() }).strict()
