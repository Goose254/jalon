import type { PageIcon, PageIconColor, PageKind } from '@jalon/shared'

/** Noms des icônes disponibles */
export type IconName =
  | 'home'
  | 'chart'
  | 'clock'
  | 'folder'
  | 'board'
  | 'doc'
  | 'users'
  | 'audit'
  | 'search'
  | 'bell'
  | 'chevD'
  | 'grip'
  | 'chevU'
  | 'toTop'
  | 'toBottom'
  | 'chevR'
  | 'plus'
  | 'copy'
  | 'download'
  | 'check'
  | 'x'
  | 'key'
  | 'phone'
  | 'lock'
  | 'logout'
  | 'user'
  | 'laptop'
  | 'warn'
  | 'info'
  | 'gitlab'
  | 'sun'
  | 'moon'
  | 'monitor'
  | 'panelRight'
  | 'focus'
  | 'fullWidth'
  | 'star'
  | 'menu'

/** Propriétés d'une icône */
export type IconProps = {
  /** Icône à dessiner */
  name: IconName
  /** Classe CSS ajoutée à l'élément svg */
  className?: string
}

/** Propriétés de l'icône d'une page ou d'un dossier */
export type PageIconProps = {
  /** Genre : décide de l'icône par défaut */
  kind: PageKind
  /** Nom d'icône du catalogue ; absent, l'icône par défaut du genre */
  icon?: PageIcon | null
  /** Nom de couleur du catalogue ; absent, la couleur du texte voisin */
  color?: PageIconColor | null
  /** Dossier déplié : change l'icône par défaut d'un dossier */
  open?: boolean
  /** Classe CSS ajoutée à l'élément svg */
  className?: string
}
