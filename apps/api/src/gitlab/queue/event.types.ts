// -- Imports bibliothèques --
import type { GitlabEventState } from '@jalon/shared'

// -- Imports internes --
import type { JsonValue } from '../../audit/audit.types.js'

/** La charge d'un webhook : un objet JSON, rangé tel quel. */
export type EventPayload = { [key: string]: JsonValue }

/** Un événement pris par le worker. */
export type ClaimedEvent = {
  id: string
  linkId: string
  kind: string
  payload: unknown
  receivedAt: Date
  /** Nombre d'essais, celui-ci compris. */
  attempts: number
}

/** Un événement abandonné, tel que les administrateurs du projet le voient : jamais la charge. */
export type DeadEventView = {
  id: string
  linkId: string
  repository: string
  kind: string
  receivedAt: Date
  attempts: number
  /** Code court de la dernière erreur. */
  error: string | null
}

export type EventStateView = { id: string; state: GitlabEventState }
