// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import { CONNECTION_READ_KEYS, CONNECTION_WRITE_KEYS } from './oauth.constants.js'
import type { ConnectionAccess, ConnectionLimits } from './oauth.types.js'
import type { Narrowing } from '../authz/narrowing.js'

/** Les clés qu'une connexion peut porter, selon ce que la personne a choisi. */
export const connectionKeys = (access: ConnectionAccess): readonly PermissionKey[] =>
  access === 'write' ? CONNECTION_WRITE_KEYS : CONNECTION_READ_KEYS

/**
 * La restriction d'une connexion sur le jeu de clés de la personne : la liste des clés des outils MCP, réduite à la
 * lecture si la personne l'a choisie, et les projets et espaces choisis. Comme pour un jeton de compte de service, dès
 * que des limites existent, une liste absente est vide.
 */
export const toConnectionNarrowing = (
  connectionId: string,
  userId: string,
  access: ConnectionAccess,
  limits: ConnectionLimits,
): Narrowing => ({
  userId,
  connectionId,
  permissions: new Set(connectionKeys(access)),
  projects: limits === null ? null : new Set(limits.projects),
  spaces: limits === null ? null : new Set(limits.spaces),
})
