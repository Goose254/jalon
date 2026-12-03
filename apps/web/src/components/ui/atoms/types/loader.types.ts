// -- Imports internes --
import type { LogoTone } from '@/components/ui/atoms/types/brand.types'

/** Mouvements du piquet : bandes qui défilent, bandes qui s'allument, piquet qui se plante */
export type PoleLoaderVariant = 'run' | 'gauge' | 'plant'

/** Propriétés du piquet animé */
export type PoleLoaderProps = {
  /** Mouvement du piquet */
  variant: PoleLoaderVariant
  /** Côté du carré dans lequel le piquet est dessiné, en pixels */
  size?: number
  /** Variante de couleur */
  tone?: LogoTone
}

/** Propriétés du chemin de trois piquets plantés l'un après l'autre */
export type PathLoaderProps = {
  /** Largeur du dessin, en pixels ; la hauteur en découle */
  width?: number
}

/** Propriétés du logotype animé */
export type WordmarkLoaderProps = {
  /** Corps du logotype, en pixels */
  size?: number
}

/** Repère du chemin d'attente : position et échelle dans la grille 86 x 52 */
export type PathStake = {
  /** Décalage horizontal */
  x: number
  /** Décalage vertical */
  y: number
  /** Échelle du piquet */
  scale: number
}
