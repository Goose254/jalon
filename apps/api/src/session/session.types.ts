/** Méthode par laquelle la session a été ouverte. */
export type SignInMethod = 'local' | 'gitlab'

/** Contenu d'une session stockée dans Valkey. Les dates sont en millisecondes depuis l'époque. */
export type SessionData = {
  userId: string
  createdAt: number
  lastSeenAt: number
  ip: string | null
  userAgent: string | null
  method: SignInMethod
  /** Vrai pour la session d'un invité : durées plus courtes, et la garde vérifie que le compte est bien un invité. */
  guest?: boolean
}

/** Session lue : ses données et son identifiant, qui ne quitte jamais le serveur ni le cookie. */
export type Session = SessionData & { id: string }

/** Session désignée par l'empreinte SHA-256 de son identifiant : de quoi l'afficher ou la repérer, jamais s'en servir. */
export type SessionSummary = SessionData & { ref: string }

export type CreateSessionInput = {
  userId: string
  ip: string | null
  userAgent: string | null
  method: SignInMethod
  guest?: boolean
}
