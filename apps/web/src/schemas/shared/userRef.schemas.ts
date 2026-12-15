// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { avatarSchema } from '@/schemas/shared/avatar.schemas'

/** Référence à un compte (auteur, acteur, responsable) telle que toutes les vues de l'API la citent, avatar compris */
export const userRefSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  kind: z.enum(['person', 'service_account', 'guest']).optional(),
  avatar: avatarSchema.optional(),
})
