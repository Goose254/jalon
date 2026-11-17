// -- Imports bibliothèques --
import type { VersionState } from '@jalon/shared'

// -- Imports internes --
import type { PlanningTotals } from '@/types/releases/releases.types'

/** Clés des textes de refus d'une action sur les versions */
export type ReleaseErrorKey =
  | 'forbidden'
  | 'notFound'
  | 'name_taken'
  | 'version_in_use'
  | 'unfinished_tickets'
  | 'version_archived'
  | 'version_state'
  | 'invalid'
  | 'generic'

/** Propriétés du message d'un refus */
export type ReleaseErrorProps = {
  error: Error
}

/** Propriétés de la barre d'avancement */
export type ProgressBarProps = {
  done: number
  total: number
  /** Nom de la barre pour les lecteurs d'écran, avec ses chiffres */
  label: string
}

/** Propriétés de l'avancement d'une version : la barre, puis les tickets et les points en toutes lettres */
export type VersionProgressProps = {
  totals: PlanningTotals
}

/** Propriétés de la pastille d'état d'une version */
export type VersionStateBadgeProps = {
  state: VersionState
}
