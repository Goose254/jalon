// -- Imports internes --
import type { AutomationSource } from '@/types/gitlab/gitlab.types'

/** Propriétés de la ligne d'un déplacement automatique */
export type AutomaticMoveProps = {
  source: AutomationSource
  /** Nom du statut atteint */
  status: string
}
