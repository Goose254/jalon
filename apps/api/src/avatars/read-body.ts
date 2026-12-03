// -- Imports bibliothèques --
import { BadRequestException, PayloadTooLargeException } from '@nestjs/common'
import type { Request } from 'express'

/**
 * Lit le corps brut de la requête en mémoire, borné : une image d'avatar est petite, et elle est contrôlée en entier
 * avant d'être rangée. Au-delà de `limit` octets, le flux est abandonné (413) ; un corps absent est refusé (400).
 */
export const readBody = async (request: Request, limit: number): Promise<Buffer> => {
  const declared = Number(request.headers['content-length'])
  if (Number.isFinite(declared) && declared > limit) {
    throw new PayloadTooLargeException('Fichier trop volumineux.')
  }
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    size += (chunk as Buffer).length
    if (size > limit) {
      request.resume()
      throw new PayloadTooLargeException('Fichier trop volumineux.')
    }
    chunks.push(chunk as Buffer)
  }
  if (size === 0) {
    throw new BadRequestException({
      statusCode: 400,
      message: 'Image absente.',
      reason: 'malformed',
    })
  }

  return Buffer.concat(chunks)
}
