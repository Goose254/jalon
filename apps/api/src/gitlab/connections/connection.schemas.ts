// -- Imports bibliothèques --
import { GITLAB_CONNECTION_NAME_MAX } from '@jalon/shared'
import { z } from 'zod'

const name = z.string().trim().min(1).max(GITLAB_CONNECTION_NAME_MAX)
const baseUrl = z.string().trim().min(1).max(500)
const token = z.string().trim().min(8).max(500)

export const createConnectionBody = z.object({ name, baseUrl, token }).strict()

export const updateConnectionBody = z
  .object({ name, baseUrl, token })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)

export type CreateConnectionBody = z.infer<typeof createConnectionBody>
export type UpdateConnectionBody = z.infer<typeof updateConnectionBody>
