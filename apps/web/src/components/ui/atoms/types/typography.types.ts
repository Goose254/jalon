// -- Imports bibliothèques --
import type { ReactNode } from 'react'

/** Propriétés d'un titre de section */
export type SectionTitleProps = {
  /** Niveau du titre : 2 pour la première section d'un onglet ou d'une page, 3 pour ses sous-sections, 4 en dessous */
  level: 2 | 3 | 4
  /** Identifiant du titre, repris par `aria-labelledby` */
  id?: string
  /** Classe de mise en page (marges, alignement) ; la taille et la graisse viennent du niveau */
  className?: string
  /** Détermine si le titre est lu seulement par les lecteurs d'écran */
  hidden?: boolean
  /** Texte du titre */
  children: ReactNode
}
