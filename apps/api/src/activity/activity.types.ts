// -- Imports bibliothèques --
import type { ActivityKind, AvatarRef } from '@jalon/shared'

/** Un événement du flux : ce qui s'est passé, quand, par qui, et sur quoi. */
export type ActivityEvent = {
  /** Identifiant stable de l'événement, aussi sa clé d'ordre. */
  id: string
  kind: ActivityKind
  at: string
  actor: { id: string; displayName: string; avatar: AvatarRef } | null
  project: { id: string; key: string; name: string }
  issue: { key: string; number: number; title: string } | null
  page: { id: string; title: string; spaceKey: string } | null
  /** Statut quitté et statut rejoint, ou nouveau responsable (`to`), ou nom du sprint ou de la version, ou extrait du commentaire. */
  detail: { from: string | null; to: string | null; name: string | null; excerpt: string | null }
}

export type ActivityPage = { events: ActivityEvent[]; nextCursor: string | null }

/** Ce que la personne lit : les projets de son flux et, parmi eux, ceux dont elle lit la base de connaissances. */
export type ActivityScope = {
  projectIds: readonly string[]
  pageProjectIds: readonly string[]
  userId: string
}

export type ActivityFilters = {
  kinds: readonly ActivityKind[] | undefined
  actorId: string | undefined
}

/** Position dans le flux : l'instant et la clé de l'événement, comparés dans cet ordre. */
export type ActivityCursor = { at: Date; key: string }
