// -- Imports bibliothèques --
import { NotFoundException } from '@nestjs/common'
import { z } from 'zod'

const idSchema = z.uuid()

/** Identifiant de ressource : une valeur mal formée est une ressource inconnue (404), jamais une 400. */
export const resourceId = (value: string): string => {
  if (!idSchema.safeParse(value).success) {
    throw new NotFoundException()
  }

  return value
}
