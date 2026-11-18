// -- Imports bibliothèques --
import { isPermissionKey, isValidInScope } from '@jalon/shared'
import type { PermissionKey } from '@jalon/shared'
import { z } from 'zod'

const name = z.string().trim().min(1).max(120)
const description = z.string().trim().max(1000)

export const createServiceAccountBody = z
  .object({ name, description: description.optional() })
  .strict()

/** Renommer, décrire, ou les deux ; un corps vide est refusé. */
export const updateServiceAccountBody = z
  .object({ name: name.optional(), description: description.optional() })
  .strict()
  .refine((body) => Object.keys(body).length > 0)

export const deleteQuery = z.object({ force: z.enum(['true', 'false']).default('false') }).strict()

/** Un accord : un rôle de projet sur un projet, ou un rôle d'espace sur un espace autonome (un seul des deux). */
export const addGrantBody = z
  .object({
    role: z.string().min(1).max(80),
    projectId: z.uuid().optional(),
    spaceId: z.uuid().optional(),
  })
  .strict()
  .refine((body) => (body.projectId === undefined) !== (body.spaceId === undefined))

/** Une clé de projet ou d'espace : les clés d'instance n'ont pas de sens pour un jeton. */
const tokenPermission = z
  .string()
  .refine(
    (key): key is PermissionKey =>
      isPermissionKey(key) && (isValidInScope(key, 'project') || isValidInScope(key, 'space')),
  )

const ids = z.array(z.uuid()).min(1).max(100)

export const createTokenBody = z
  .object({
    name,
    expiresAt: z.iso.datetime({ offset: true }),
    permissions: z.array(tokenPermission).min(1).max(100).optional(),
    projects: ids.optional(),
    spaces: ids.optional(),
  })
  .strict()

export type CreateTokenBody = z.infer<typeof createTokenBody>
