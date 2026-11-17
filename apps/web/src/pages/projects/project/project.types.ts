// -- Imports bibliothèques --
import type { ReactNode } from 'react'

// -- Imports internes --
import type { Project } from '@/types/projects/projects.types'

/** Contexte que la page d'un projet transmet à ses onglets */
export type ProjectContext = {
  project: Project
}

/** Propriétés des onglets du projet */
export type ProjectTabsProps = {
  project: Project
  /** Contenu de l'onglet courant */
  children: ReactNode
}

/** Propriétés de l'en-tête du projet */
export type ProjectHeaderProps = {
  project: Project
}
