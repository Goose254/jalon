// -- Imports bibliothèques --
import { z } from 'zod'

export const addDestinationBody = z.object({ host: z.string().trim().min(1).max(260) }).strict()

export type AddDestinationBody = z.infer<typeof addDestinationBody>
