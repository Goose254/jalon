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
}
