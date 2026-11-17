// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

/** Un projet tel que les routes le servent, avec les clés de l'appelant sur lui. */
export type ProjectView = {
  id: string
  key: string
  name: string
  description: string
  category: string | null
  lead: { id: string; displayName: string } | null
  archivedAt: Date | null
  createdAt: Date
  /** Vrai quand le projet planifie par sprints. */
  sprintsEnabled: boolean
  permissions: PermissionKey[]
}
