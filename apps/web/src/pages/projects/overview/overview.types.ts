// -- Imports internes --
import type { ProjectOverview } from '@/types/overview/projectOverview.types'
import type { Project } from '@/types/projects/projects.types'

/** Ce qui reste du sprint, en mots : des jours, le dernier jour, une fin dépassée, ou pas de fin prévue */
export type SprintTimeLeft =
  | { kind: 'left'; days: number }
  | { kind: 'lastDay' }
  | { kind: 'over'; days: number }
  | { kind: 'noEnd' }

/** Propriétés de l'en-tête de l'aperçu */
export type OverviewHeaderProps = {
  project: Project
  /** Nombre d'accès accordés ; `null` tant qu'il est inconnu */
  members: number | null
}

/** Propriétés d'une tuile du tableau de bord : le projet et ce que le serveur a compté */
export type OverviewTileProps = {
  projectId: string
  overview: ProjectOverview
}

/** Propriétés de la tuile des statuts */
export type StatusTileProps = OverviewTileProps & {
  /** Vrai quand la personne peut créer un ticket : l'état vide le propose */
  canCreate: boolean
}

/** Propriétés du tableau de bord */
export type OverviewDashboardProps = {
  projectId: string
  /** Vrai quand la personne peut créer un ticket : l'état vide le propose */
  canCreate: boolean
}
