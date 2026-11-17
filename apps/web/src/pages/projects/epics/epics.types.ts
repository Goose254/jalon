// -- Imports internes --
import type { Epic } from '@/types/releases/releases.types'

/** Propriétés du tableau des epics */
export type EpicsTableProps = {
  projectId: string
  epics: readonly Epic[]
  caption: string
}

/** Propriétés de l'avancement d'un epic */
export type EpicProgressProps = {
  epic: Epic
}

/** Propriétés des dates d'un epic */
export type EpicDatesProps = {
  epic: Epic
}
