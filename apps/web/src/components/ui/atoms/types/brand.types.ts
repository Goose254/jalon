/** Variantes de couleur de la marque : couleur, monochrome (encre du contexte) ou sur fond sombre */
export type LogoTone = 'color' | 'mono' | 'onDark'

/** Propriétés de la marque seule */
export type LogoMarkProps = {
  /** Côté du carré dans lequel la marque est dessinée, en pixels */
  size?: number
  /** Variante de couleur */
  tone?: LogoTone
  /** Classe CSS ajoutée à l'élément svg */
  className?: string
}

/** Propriétés du logotype */
export type WordmarkProps = {
  /** Corps du texte, en pixels */
  size?: number
  /** Variante de couleur */
  tone?: LogoTone
  /** Classe CSS ajoutée à l'élément */
  className?: string
}

/** Propriétés du bloc marque et logotype */
export type LogoProps = {
  /** Côté de la marque, en pixels */
  markSize?: number
  /** Corps du logotype, en pixels */
  wordSize?: number
  /** Variante de couleur */
  tone?: LogoTone
  /** Détermine si le piquet se plante à l'affichage */
  plant?: boolean
  /** Détermine si le logo réagit au survol */
  lively?: boolean
}

/** Propriétés de l'illustration du chemin de repères */
export type MarkerPathProps = {
  /** Largeur de la zone de dessin */
  width: number
  /** Hauteur de la zone de dessin */
  height: number
  /** Taille du repère le plus proche, en part de la hauteur */
  scale?: number
  /** Détermine si une ligne d'horizon est tracée */
  horizon?: boolean
  /** Variante de couleur */
  tone?: 'default' | 'onDark' | 'subtle'
  /** Classe CSS ajoutée à l'élément svg */
  className?: string
}

/** Repère du chemin : position relative et échelle */
export type MarkerPoint = {
  /** Position horizontale, entre 0 et 1 */
  x: number
  /** Position verticale du pied, entre 0 et 1 */
  y: number
  /** Échelle du repère par rapport au plus proche */
  scale: number
}

/** Repère placé sur le chemin, en coordonnées du dessin */
export type PlacedMarker = {
  /** Abscisse du coin supérieur gauche */
  x: number
  /** Ordonnée du coin supérieur gauche */
  y: number
  /** Côté du repère */
  size: number
}

/** Géométrie complète du chemin de repères */
export type MarkerPathGeometry = {
  /** Tracé du chemin pointillé, passant par le pied de chaque repère */
  path: string
  /** Repères, du plus lointain au plus proche */
  markers: PlacedMarker[]
}

/** Propriétés du dessin du piquet */
export type MarkShapesProps = {
  /** Identifiant unique du masque de découpe */
  clipId: string
  /** Bandes du piquet ; les bandes de la marque par défaut */
  bands?: readonly PoleBand[]
  /** Classes posées sur les parties du dessin, pour les animer */
  parts?: MarkPartClasses
}

/** Classes des parties du piquet : corps incliné, groupe de bandes, chaque bande, trait de sol */
export type MarkPartClasses = {
  /** Corps incliné du piquet, avec ses bandes */
  body?: string
  /** Groupe des bandes, à l'intérieur de la découpe */
  bands?: string
  /** Chaque bande */
  band?: string
  /** Trait de sol */
  ground?: string
}

/** Bande du piquet */
export type PoleBand = {
  /** Ordonnée du haut de la bande */
  y: number
  /** Hauteur de la bande */
  height: number
  /** Rôle de couleur : a (vermillon) ou b (encre) */
  role: 'a' | 'b'
}

/** Propriétés de la marque GitLab */
export type GitlabMarkProps = {
  /** Côté du carré dans lequel la marque est dessinée, en pixels */
  size?: number
  /** Classe CSS ajoutée à l'élément svg */
  className?: string
}
