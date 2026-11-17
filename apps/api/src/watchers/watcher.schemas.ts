// -- Imports bibliothèques --
import { z } from 'zod'

/** Corps de l'ajout d'un observateur : sans compte, l'appelant s'ajoute lui-même. */
export const addWatcherBody = z.strictObject({ userId: z.uuid().optional() })
