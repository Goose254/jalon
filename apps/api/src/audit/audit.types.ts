export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }

export type AuditEntry = {
  /** Auteur de l'action ; `null` pour une action sans compte (échec de connexion anonyme). */
  actorId: string | null
  action: string
  targetType?: string
  targetId?: string
  data?: JsonValue
  ip?: string | null
}

/** Position dans le journal : la date et l'identifiant du dernier événement déjà servi. */
export type AuditCursor = {
  createdAt: Date
  id: string
}

export type AuditQuery = {
  /** Catégorie d'action : le préfixe avant le premier point (`auth`, `user`, `invitation`...). */
  category?: string
  from?: Date
  to?: Date
  after?: AuditCursor
  limit: number
}

export type AuditRow = {
  id: string
  actorId: string | null
  action: string
  targetType: string | null
  targetId: string | null
  data: JsonValue | null
  ip: string | null
  createdAt: Date
}

/** Événement tel que l'administration le lit : l'auteur est résolu à la lecture, `null` s'il n'existe plus. */
export type AuditEventView = Omit<AuditRow, 'actorId'> & {
  actor: {
    id: string
    displayName: string
    email: string
    kind: 'person' | 'service_account' | 'guest'
  } | null
}

export type AuditPage = {
  events: AuditEventView[]
  nextCursor: string | null
}
