// -- Imports internes --
import type { CropRect } from '@/components/ui/molecules/fields/imageCrop.utils'

/** Propriétés du cadrage carré d'une image */
export type ImageCropperProps = {
  /** Adresse de l'image à cadrer (adresse locale d'un fichier choisi) */
  src: string
  /** Largeur d'origine de l'image, en pixels */
  width: number
  /** Hauteur d'origine de l'image, en pixels */
  height: number
  /** Nom du cadre, lu par les lecteurs d'écran */
  label: string
  /** Nom du réglage de zoom */
  zoomLabel: string
  /** Consigne de déplacement, lue par les lecteurs d'écran */
  hint: string
  /** Appelé à chaque changement du cadrage, avec la partie de l'image que le carré montre */
  onChange: (rect: CropRect) => void
}

/** Glissement en cours : le pointeur qui tient le cadre et sa dernière position */
export type CropDrag = {
  pointer: number
  x: number
  y: number
}
