// -- Imports internes --
import type { ActorKind } from '@/types/shared/actor.types'

/** Auteur d'un événement du journal */
export type AuditActor = {
  id: string
  displayName: string
  email: string
  /** `service_account` pour une application */
  kind?: ActorKind
}

/** Événement du journal d'audit */
export type AuditEvent = {
  id: string
  createdAt: string
  action: string
  targetType: string | null
  targetId: string | null
  data: unknown
  ip: string | null
  actor: AuditActor | null
}

/** Page du journal ; le curseur est nul après la dernière page */
export type AuditPage = {
  events: AuditEvent[]
  nextCursor: string | null
}

/** Catégorie d'action proposée au filtre : le préfixe avant le premier point */
export type AuditCategory = 'auth' | 'user' | 'invitation' | 'account' | 'access_request'

/** Période du journal, en jours en arrière depuis maintenant */
export type AuditPeriod = '1' | '7' | '30'

/** Filtres du journal : `all` ne filtre pas */
export type AuditFilters = {
  category: AuditCategory | 'all'
  period: AuditPeriod
}
