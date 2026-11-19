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
  /** Détermine si l'en-tête du projet est réduit : le nom du projet se loge alors à côté des onglets */
  compact?: boolean
}

/** Propriétés de l'en-tête du projet */
export type ProjectHeaderProps = {
  project: Project
  /** Détermine si l'en-tête est replié : un document ouvert veut la hauteur */
  compact?: boolean
}
