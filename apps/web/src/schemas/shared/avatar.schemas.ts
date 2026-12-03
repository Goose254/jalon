// -- Imports bibliothèques --
import { AVATAR_COLORS, AVATAR_KINDS, AVATAR_PRESETS } from '@jalon/shared'
import { z } from 'zod'

/** Forme de l'avatar d'un compte, telle que toutes les vues de l'API le citent */
export const avatarSchema = z.object({
  kind: z.enum(AVATAR_KINDS),
  color: z.enum(AVATAR_COLORS).optional(),
  preset: z.enum(AVATAR_PRESETS).optional(),
  version: z.number().int().optional(),
})
