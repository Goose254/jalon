// -- Imports bibliothèques --
import type { ReactNode } from 'react'

// -- Imports internes --
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'

/** Une part d'une barre segmentée */
export type MeterSegment = {
  key: string
  /** Nom de la part, écrit dans la légende */
  label: string
  /** Valeur de la part : sa largeur est proportionnelle */
  value: number
  /** Valeur écrite dans la légende (le nombre, sa part) : le texte équivalent de la barre */
  valueText: string
  /** Teinte de la part ; elle n'est jamais seule à porter le sens */
  tone: StatusTone
}

/** Propriétés d'une barre segmentée */
export type SegmentedBarProps = {
  segments: MeterSegment[]
}

/** Une ligne d'un classement */
export type RankedBarItem = {
  key: string
  /** Ce qui est classé : un nom, un lien, un avatar */
  label: ReactNode
  /** Valeur de la ligne : la longueur de sa barre, rapportée à la plus grande */
  value: number
  /** Valeur écrite au bout de la ligne */
  valueText: string
}

/** Propriétés d'un classement à barres */
export type RankedBarsProps = {
  /** Nom de la liste pour les lecteurs d'écran */
  label: string
  items: RankedBarItem[]
}
