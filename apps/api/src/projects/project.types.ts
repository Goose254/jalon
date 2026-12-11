// -- Imports bibliothèques --
import type { PermissionKey, ProjectEntryTab } from '@jalon/shared'

// -- Imports internes --
import type { UserRef } from '../identity/user-ref.js'

/** Un projet tel que les routes le servent, avec les clés de l'appelant sur lui. */
export type ProjectView = {
  id: string
  key: string
  name: string
  description: string
  category: string | null
  lead: UserRef | null
  archivedAt: Date | null
  createdAt: Date
  /** Vrai quand le projet planifie par sprints. */
  sprintsEnabled: boolean
  /** Vrai quand le projet suit le temps passé sur ses tickets. */
  timeTrackingEnabled: boolean
  /** Onglet qui s'ouvre à l'entrée du projet pour qui suit le choix du projet. */
  entryTab: ProjectEntryTab
  permissions: PermissionKey[]
}
