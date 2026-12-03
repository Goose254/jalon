// -- Imports bibliothèques --
import type { ReactNode } from 'react'

// -- Imports internes --
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'

/** Propriétés d'une tuile de chiffre. */
export type StatTileProps = {
  /** Ce que le chiffre mesure */
  label: string
  /** Le chiffre, déjà écrit */
  value: ReactNode
  /** Précision sous le chiffre (l'unité, la période) */
  hint?: string
  /** Ton du chiffre ; neutre par défaut */
  tone?: StatusTone
}
