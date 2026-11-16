// -- Imports internes --
import type { SessionSummary, SignInMethod } from './session.types.js'

/** Session telle que les écrans la montrent : sa référence, jamais son identifiant. */
export type SessionView = {
  ref: string
  userAgent: string | null
  ip: string | null
  method: SignInMethod
  createdAt: string
  lastSeenAt: string
  /** Vrai pour la session de la requête ; faux dans les listes vues par un administrateur. */
  current: boolean
}

export const toSessionView = (summary: SessionSummary, currentRef: string | null): SessionView => ({
  ref: summary.ref,
  userAgent: summary.userAgent,
  ip: summary.ip,
  method: summary.method,
  createdAt: new Date(summary.createdAt).toISOString(),
  lastSeenAt: new Date(summary.lastSeenAt).toISOString(),
  current: summary.ref === currentRef,
})
