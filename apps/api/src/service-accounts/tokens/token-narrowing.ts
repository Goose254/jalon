// -- Imports bibliothèques --
import { isPermissionKey } from '@jalon/shared'
import type { PermissionKey } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { Narrowing } from '../../authz/narrowing.js'
import type { TokenNarrowing } from '../service-account.types.js'

const stored = z
  .object({
    permissions: z.array(z.string().refine(isPermissionKey)).optional(),
    projects: z.array(z.uuid()).optional(),
    spaces: z.array(z.uuid()).optional(),
  })
  .strict()

/** La restriction lue en base : `null` quand le jeton n'en a pas, `undefined` quand la valeur est illisible (le jeton est refusé). */
export const readNarrowing = (value: unknown): TokenNarrowing | null | undefined => {
  if (value === null || value === undefined) {
    return null
  }
  const parsed = stored.safeParse(value)

  return parsed.success ? (parsed.data as TokenNarrowing) : undefined
}

/**
 * La restriction que l'évaluateur applique aux droits du compte pour la durée d'une requête. Les projets et
 * les espaces forment une seule cible : dès que l'une des deux listes est présente, l'autre, si elle manque,
 * est vide.
 */
export const toNarrowing = (userId: string, narrowing: TokenNarrowing | null): Narrowing => {
  const targeted = narrowing?.projects !== undefined || narrowing?.spaces !== undefined

  return {
    userId,
    permissions:
      narrowing?.permissions === undefined ? null : new Set<PermissionKey>(narrowing.permissions),
    projects: targeted ? new Set(narrowing?.projects ?? []) : null,
    spaces: targeted ? new Set(narrowing?.spaces ?? []) : null,
  }
}
