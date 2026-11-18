// -- Imports bibliothèques --
import type { ReactNode } from 'react'

// -- Imports internes --
import type { IconName } from '@/components/ui/atoms/types/icon.types'

/** Propriétés d'une carte */
export type CardProps = {
  /** Titre de la carte */
  title?: string
  /** Niveau du titre : 2 par défaut, 3 quand la carte est une sous-section d'un titre de niveau 2 */
  headingLevel?: 2 | 3
  /** Pastille posée à côté du titre : un compteur, un état */
  titleBadge?: ReactNode
  /** Phrase d'explication sous le titre */
  description?: string
  /** Action alignée à droite de l'en-tête */
  action?: ReactNode
  /** Contenu de la carte, sous l'en-tête */
  children?: ReactNode
}

/** Propriétés d'une ligne de carte */
export type CardRowProps = {
  /** Icône avant le libellé */
  icon?: IconName
  /** Libellé de la ligne */
  label: string
  /** Précision sous le libellé */
  sublabel?: string
  /** Action alignée à droite */
  action?: ReactNode
}

/** Propriétés de l'en-tête de page */
export type PageHeaderProps = {
  /** Titre de la page, titre de niveau 1 */
  title: string
  /** Phrase d'explication sous la règle rayée */
  subtitle?: string
  /** Ligne au-dessus du titre : clé, catégorie, pastilles d'état */
  eyebrow?: ReactNode
  /** Actions alignées à droite du titre */
  actions?: ReactNode
}

/** Propriétés de la zone de contenu d'une carte */
export type CardBodyProps = {
  /** Contenu de la zone */
  children: ReactNode
}
