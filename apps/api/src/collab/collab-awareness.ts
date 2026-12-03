/*
 * La présence d'une connexion : le serveur impose l'identité, aucun client ne parle pour un autre, et rien d'autre
 * que l'identité et la position du curseur n'est relayé.
 */

// -- Imports bibliothèques --
import type { Document } from '@hocuspocus/server'

// -- Imports internes --
import { AWARENESS_IDS_PER_CONNECTION, CURSOR_MAX_LENGTH } from './collab.constants.js'
import type { CollabContext } from './collab.types.js'

type States = Map<number, Record<string, unknown>>

/** La position du curseur si elle a la forme d'une paire d'extrémités et une taille raisonnable. */
const cursorOf = (value: unknown): Record<string, unknown> | null => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null
  }
  const cursor = value as Record<string, unknown>
  const keys = Object.keys(cursor)
  if (keys.some((key) => key !== 'anchor' && key !== 'head')) {
    return null
  }
  try {
    return JSON.stringify(cursor).length <= CURSOR_MAX_LENGTH ? cursor : null
  } catch {
    return null
  }
}

/**
 * Réécrit une mise à jour de présence en place. Un identifiant déjà tenu par une autre connexion du document est
 * écarté (pas d'usurpation, pas d'effacement de la présence d'un autre) et une connexion n'en tient qu'un nombre
 * borné ; chaque état conservé porte l'identité du compte authentifié.
 */
export const imposeIdentity = (
  document: Document,
  connection: Parameters<Document['getClients']>[0],
  context: CollabContext,
  states: States,
  removedClients: Set<number>,
): void => {
  const mine = document.getClients(connection)
  const heldByOther = (id: number): boolean =>
    document
      .getConnections()
      .some((other) => other !== connection && document.getClients(other).has(id))
  // Les identifiants nouveaux de cette mise à jour comptent avec ceux que la connexion tient déjà.
  const owned = new Set<number>(mine)
  const allowed = (id: number): boolean => {
    if (heldByOther(id)) {
      return false
    }
    if (owned.has(id)) {
      return true
    }
    if (owned.size >= AWARENESS_IDS_PER_CONNECTION) {
      return false
    }
    owned.add(id)

    return true
  }
  for (const [id, state] of [...states]) {
    if (!allowed(id)) {
      states.delete(id)
      continue
    }
    const cursor = cursorOf(state['cursor'])
    for (const key of Object.keys(state)) {
      delete state[key]
    }
    state['user'] = {
      userId: context.userId,
      name: context.displayName,
      color: context.color,
      ...(context.avatar === undefined ? {} : { avatar: context.avatar }),
    }
    if (cursor !== null) {
      state['cursor'] = cursor
    }
  }
  for (const id of [...removedClients]) {
    if (!allowed(id)) {
      removedClients.delete(id)
    }
  }
}
