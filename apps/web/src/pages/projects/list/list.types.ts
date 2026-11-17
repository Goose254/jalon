// -- Imports internes --
import type { Project } from '@/types/projects/projects.types'

/** Propriétés de la liste des projets */
export type ProjectsListProps = {
  /** Détermine si la personne peut créer un projet : l'état vide propose alors de le faire */
  canCreate: boolean
  /** Appelé au clic sur « Nouveau projet » de l'état vide */
  onCreate: () => void
}

/** Propriétés du tableau des projets */
export type ProjectsTableProps = {
  projects: readonly Project[]
  /** Détermine si un filtre ou une recherche est actif, pour choisir le texte de l'état vide */
  filtered: boolean
  canCreate: boolean
  onCreate: () => void
  onOpen: (project: Project) => void
}
