// -- Imports bibliothèques --
import { BadRequestException } from '@nestjs/common'
import { z } from 'zod'
import type { ZodType } from 'zod'

/** Nombre d'éléments par page par défaut et au plus. */
export const PAGE_DEFAULT = 50
export const PAGE_MAX = 100

/** Les paramètres de pagination communs ; un paramètre inconnu est refusé. */
export const pagingShape = {
  cursor: z.string().min(1).max(300).optional().describe('Opaque cursor from the previous page.'),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PAGE_MAX)
    .default(PAGE_DEFAULT)
    .describe('Items per page, 1 to 100.'),
}

export const pagingQuery = z.object(pagingShape).strict()

/** Enveloppe d'une liste : les éléments, et le curseur de la page suivante (`null` après la dernière). */
export const pageOf = <T extends ZodType>(item: T, id: string) =>
  z
    .object({ items: z.array(item), nextCursor: z.string().nullable() })
    .meta({ id, description: 'A page of results.' })

const encode = (key: string): string =>
  Buffer.from(JSON.stringify({ k: key })).toString('base64url')

const decode = (cursor: string): string => {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'k' in parsed &&
      typeof parsed.k === 'string'
    ) {
      return parsed.k
    }
  } catch {
    // Un curseur illisible est refusé ci-dessous.
  }
  throw new BadRequestException()
}

/**
 * Découpe une liste bornée qui n'a pas de pagination propre : triée par la clé donnée (ordre des octets), la page
 * suivante commence après la clé du curseur. La clé identifie l'élément de façon unique.
 */
export const paginateList = <T>(
  all: readonly T[],
  paging: { cursor?: string | undefined; limit: number },
  keyOf: (item: T) => string,
): { items: T[]; nextCursor: string | null } => {
  const sorted = [...all].sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0))
  const after = paging.cursor === undefined ? undefined : decode(paging.cursor)
  const rest = after === undefined ? sorted : sorted.filter((item) => keyOf(item) > after)
  const items = rest.slice(0, paging.limit)
  const last = items.at(-1)

  return {
    items,
    nextCursor: rest.length > paging.limit && last !== undefined ? encode(keyOf(last)) : null,
  }
}
