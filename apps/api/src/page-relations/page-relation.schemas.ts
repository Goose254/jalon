// -- Imports bibliothèques --
import { z } from 'zod'

/** Au plus cette longueur pour la note d'un lien. */
const NOTE_MAX = 200

/** Ajouter un lien : la cible (page ou dossier par identifiant, ticket par clé) et une note facultative. */
export const addRelationBody = z
  .object({
    target: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('page'), id: z.uuid() }).strict(),
      z.object({ kind: z.literal('issue'), key: z.string().trim().min(1).max(50) }).strict(),
    ]),
    note: z.string().trim().max(NOTE_MAX).optional(),
  })
  .strict()
