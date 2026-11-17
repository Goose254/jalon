/** Noms des icônes disponibles */
export type IconName =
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

/** Propriétés d'une icône */
export type IconProps = {
  /** Icône à dessiner */
  name: IconName
  /** Classe CSS ajoutée à l'élément svg */
  className?: string
}
