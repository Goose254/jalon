// -- Imports bibliothèques --
import { AsyncLocalStorage } from 'node:async_hooks'

import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type { Snapshot } from './authz.types.js'

/**
 * Restriction d'un jeton d'API aux droits de son compte de service. Une liste de clés absente (`null`) ne
 * restreint pas ; les projets et les espaces sont soit tous deux `null` (aucune cible), soit tous deux présents,
 * et ne gardent que leurs éléments.
 */
export type Narrowing = {
  /** Compte dont le jeu de clés est restreint : aucun autre compte n'est touché. */
  userId: string
  /** Connexion d'assistant qui a posé la restriction ; absente pour un jeton de compte de service. */
  connectionId?: string
  permissions: ReadonlySet<PermissionKey> | null
  projects: ReadonlySet<string> | null
  spaces: ReadonlySet<string> | null
}

type RequestScope = { narrowing: Narrowing | null }

const storage = new AsyncLocalStorage<RequestScope>()

/** Ouvre le contexte d'une requête : la restriction posée par l'authentification vaut pour tout le traitement. */
export const requestScope = (_request: unknown, _response: unknown, next: () => void): void => {
  storage.run({ narrowing: null }, next)
}

/** Pose la restriction de la requête ; sans contexte ouvert la requête n'est pas authentifiée (erreur). */
export const narrowRequest = (narrowing: Narrowing): void => {
  const scope = storage.getStore()
  if (scope === undefined) {
    throw new Error('Aucun contexte de requête : la restriction du jeton ne peut pas être posée.')
  }
  scope.narrowing = narrowing
}

/** Restriction posée sur la requête en cours, `null` hors requête ou sans jeton. */
export const currentNarrowing = (): Narrowing | null => storage.getStore()?.narrowing ?? null

/**
 * Vrai quand la requête en cours porte la restriction de cette connexion d'assistant. Sans elle, la personne serait
 * évaluée avec tous ses droits : l'appelant refuse.
 */
export const connectionNarrowed = (userId: string, connectionId: string): boolean => {
  const narrowing = currentNarrowing()

  return (
    narrowing !== null && narrowing.userId === userId && narrowing.connectionId === connectionId
  )
}

const only = (
  keys: ReadonlySet<PermissionKey>,
  allowed: ReadonlySet<PermissionKey> | null,
): Set<PermissionKey> => new Set([...keys].filter((key) => allowed === null || allowed.has(key)))

/** Le jeu de clés restreint : clés du compte croisées avec celles du jeton, projets et espaces du jeton seuls. */
export const narrowSnapshot = (snapshot: Snapshot, narrowing: Narrowing): Snapshot => {
  const scoped = (
    held: ReadonlyMap<string, ReadonlySet<PermissionKey>>,
    allowed: ReadonlySet<string> | null,
  ): Map<string, ReadonlySet<PermissionKey>> =>
    new Map(
      [...held]
        .filter(([id]) => allowed === null || allowed.has(id))
        .map(([id, keys]) => [id, only(keys, narrowing.permissions)]),
    )

  return {
    instanceRoles: snapshot.instanceRoles,
    instance: only(snapshot.instance, narrowing.permissions),
    projects: scoped(snapshot.projects, narrowing.projects),
    spaces: scoped(snapshot.spaces, narrowing.spaces),
  }
}
