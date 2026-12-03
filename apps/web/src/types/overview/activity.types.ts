// -- Imports bibliothèques --
import type { ActivityKind, AvatarRef } from '@jalon/shared'

export type ActivityEvent = {
  id: string
  kind: ActivityKind
  at: string
  actor: { id: string; displayName: string; avatar?: AvatarRef } | null
  project: { id: string; key: string; name: string }
  issue: { key: string; number: number; title: string } | null
  page: { id: string; title: string; spaceKey: string } | null
  detail: { from: string | null; to: string | null; name: string | null; excerpt: string | null }
}

export type ActivityPage = { events: ActivityEvent[]; nextCursor: string | null }

/** Filtres du flux : genres et personne. */
export type ActivityFilters = { kinds: ActivityKind[]; actorId: string | null }
