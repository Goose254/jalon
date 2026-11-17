// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

/** Un espace tel que la base le sert. */
export type SpaceRow = {
  id: string
  key: string
  name: string
  description: string
  /** Renseigné pour la base de connaissances d'un projet, nul pour un espace autonome. */
  projectId: string | null
  archivedAt: Date | null
  createdAt: Date
}

/** Un espace tel que les routes le servent, avec les clés de l'appelant sur lui. */
export type SpaceView = SpaceRow & { permissions: PermissionKey[] }

export type NewSpace = { key: string; name: string; description?: string }

export type SpaceChange = { name?: string; description?: string }

/** Ligne de la liste d'administration : de quoi reconnaître un espace, rien de son contenu. */
export type SpaceAdminRow = {
  id: string
  key: string
  name: string
  projectId: string | null
  memberCount: number
  pageCount: number
  archivedAt: Date | null
}
