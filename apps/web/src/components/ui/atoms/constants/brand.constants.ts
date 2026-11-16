// -- Imports internes --
import type { MarkerPoint, PoleBand } from '@/components/ui/atoms/types/brand.types'

/** Nom du produit, utilisé comme nom accessible du logotype. */
export const BRAND_NAME: string = 'Jalon'

/** Lettre j sans point (U+0237) : son point est un repère vermillon dessiné en CSS. */
export const WORDMARK_INITIAL: string = 'ȷ'

/** Suite du logotype après l'initiale. */
export const WORDMARK_REST: string = 'alon'

/** Polygone du piquet, dans une grille de 32 px. */
export const POLE_POINTS: string = '13.3,1 18.7,1 18.7,28 16,31.3 13.3,28'

/** Inclinaison du piquet, en degrés, autour de son pied. */
export const POLE_ROTATION: string = 'rotate(11 16 31.3)'

/** Bandes du piquet : ordonnée, hauteur et rôle de couleur. */
export const POLE_BANDS: readonly PoleBand[] = [
  { y: 0, height: 7.5, role: 'a' },
  { y: 7.5, height: 6.5, role: 'b' },
  { y: 14, height: 6.5, role: 'a' },
  { y: 20.5, height: 12, role: 'b' },
]

/** Repères du chemin, du plus proche au plus lointain. */
export const MARKER_POINTS: readonly MarkerPoint[] = [
  { x: 0.2, y: 0.94, scale: 1 },
  { x: 0.58, y: 0.8, scale: 0.8 },
  { x: 0.4, y: 0.66, scale: 0.6 },
  { x: 0.6, y: 0.56, scale: 0.46 },
  { x: 0.48, y: 0.49, scale: 0.34 },
  { x: 0.55, y: 0.44, scale: 0.26 },
  { x: 0.51, y: 0.41, scale: 0.19 },
]
