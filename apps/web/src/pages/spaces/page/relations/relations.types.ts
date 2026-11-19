// -- Imports internes --
import type { RelationTarget } from '@/types/spaces/spaces.types'

/** Propriétés du choix de ce qu'on lie à une page */
export type RelationPickerProps = {
  /** Page d'où part le lien, exclue des résultats */
  pageId: string
  /** Appelé avec la cible choisie */
  onPick: (target: RelationTarget) => void
}
