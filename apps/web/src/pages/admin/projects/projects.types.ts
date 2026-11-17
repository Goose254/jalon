// -- Imports internes --
import type { AdminProject } from '@/types/admin/authz.types'

/** Propriétés du tableau des projets de l'instance */
export type ProjectsTableProps = {
  projects: readonly AdminProject[]
  /** Détermine si une recherche est active, pour choisir le texte de l'état vide */
  filtered: boolean
  onGrant: (project: AdminProject) => void
}

/** Propriétés de la boîte « m'accorder l'accès » */
export type SelfGrantDialogProps = {
  /** Projet visé ; nul quand la boîte est fermée */
  project: AdminProject | null
  onClose: () => void
}
