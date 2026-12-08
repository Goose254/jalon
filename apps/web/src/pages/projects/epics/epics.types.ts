// -- Imports internes --
import type { Epic } from '@/types/releases/releases.types'

/** Propriétés du tableau des epics */
export type EpicsTableProps = {
  projectId: string
  epics: readonly Epic[]
  caption: string
  /** Détermine si la colonne des couleurs propose de les changer ; absente, la liste est en lecture seule */
  colorEditable?: boolean
}

/** Propriétés du choix de couleur d'un epic dans le tableau */
export type EpicColorCellProps = {
  projectId: string
  epic: Epic
}

/** Propriétés de l'avancement d'un epic */
export type EpicProgressProps = {
  epic: Epic
}

/** Propriétés des dates d'un epic */
export type EpicDatesProps = {
  epic: Epic
}
