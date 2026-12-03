// -- Imports bibliothèques --
import type { ReactNode } from 'react'

/** Colonne d'un tableau de données */
export type DataTableColumn<Row> = {
  /** Clé unique de la colonne */
  key: string
  /** En-tête de la colonne ; vide pour une colonne d'action */
  header: ReactNode
  /** Contenu de la cellule pour une ligne */
  render: (row: Row) => ReactNode
  /** Alignement du contenu */
  align?: 'left' | 'right'
  /** Détermine si le contenu reste sur une seule ligne */
  nowrap?: boolean
  /** Détermine si le texte est en couleur secondaire */
  muted?: boolean
  /** Largeur du tableau, en pixels, sous laquelle la colonne est retirée ; les colonnes de moindre intérêt montent plus haut */
  hideBelow?: number
  /** Détermine si la colonne prend la largeur restante et coupe son contenu d'une ellipse plutôt que de le replier */
  grow?: boolean
}

/** Sélection de lignes d'un tableau : une colonne de cases à cocher en tête, dont celle de l'en-tête coche toute la page */
export type DataTableSelection<Row> = {
  /** Identifiants (`getRowKey`) des lignes cochées */
  selected: ReadonlySet<string>
  /** Coche ou décoche une ligne ; `range` est vrai quand Maj est tenu : la plage depuis la dernière ligne touchée */
  onToggle: (id: string, range: boolean) => void
  /** Coche toutes les lignes de la page, ou les décoche quand elles le sont toutes */
  onTogglePage: () => void
  /** Nom accessible de la case d'une ligne */
  rowLabel: (row: Row) => string
  /** Nom accessible de la case de l'en-tête */
  pageLabel: string
}

/** Propriétés du tableau de données */
export type DataTableProps<Row> = {
  /** Colonnes, dans l'ordre */
  columns: readonly DataTableColumn<Row>[]
  /** Lignes à afficher */
  rows: readonly Row[]
  /** Identifiant stable d'une ligne */
  getRowKey: (row: Row) => string
  /** Légende du tableau, lue par les lecteurs d'écran */
  caption: string
  /** Appelé au clic ou à la touche Entrée sur une ligne ; rend la ligne cliquable */
  onRowClick?: (row: Row) => void
  /** Détermine si la ligne est estompée (compte désactivé) */
  isRowMuted?: (row: Row) => boolean
  /** Densité : 60 px par défaut, 56 px pour le journal et les tableaux imbriqués */
  density?: 'default' | 'audit' | 'compact'
  /** Contenu affiché à la place du tableau quand il n'y a aucune ligne */
  emptyState?: ReactNode
  /** Détermine si les lignes se révèlent en cascade au premier affichage */
  reveal?: boolean
  /** Détermine si le tableau est posé dans une carte : sans cadre propre, séparé de l'en-tête par un filet */
  embedded?: boolean
  /** Ajoute la colonne de cases à cocher ; absente, le tableau ne se sélectionne pas */
  selection?: DataTableSelection<Row>
}

/** Propriétés de la case à cocher d'une ligne de tableau */
export type SelectCellProps = {
  /** Nom accessible de la case */
  label: string
  checked: boolean
  /** Vrai quand une partie seulement des lignes est cochée (la case de l'en-tête) */
  indeterminate?: boolean
  /** Appelé au clic ; `range` est vrai quand Maj est tenu */
  onToggle: (range: boolean) => void
}

/** Propriétés de la barre d'une sélection de lignes */
export type SelectionBarProps = {
  /** Nombre de lignes cochées */
  count: number
  /** Texte du nombre de lignes cochées, par exemple « 3 tickets sélectionnés » */
  summary: string
  /** Actions possibles sur la sélection */
  children: ReactNode
  /** Vrai quand toute la page est cochée : le bouton « tout sélectionner » n'a alors plus de sens */
  allOnPage: boolean
  /** Texte du bouton qui coche toute la page */
  selectPageLabel: string
  onSelectPage: () => void
  /** Texte du bouton qui coche tous les résultats du filtre ; absent, le bouton n'existe pas */
  selectAllLabel?: string
  onSelectAll?: () => void
  /** Texte du bouton qui vide la sélection */
  clearLabel: string
  onClear: () => void
  /** Nom de la région pour les lecteurs d'écran */
  label: string
}
