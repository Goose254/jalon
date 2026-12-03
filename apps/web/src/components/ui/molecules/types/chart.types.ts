// -- Imports bibliothèques --
import type { KeyboardEvent, ReactNode, RefObject } from 'react'

/** Une série de valeurs alignée sur les catégories d'un graphique ; `null` : pas de valeur ce jour-là. */
export type ChartSeries = {
  /** Identifiant stable de la série */
  key: string
  /** Libellé de la série, repris par la légende et le tableau */
  label: string
  values: readonly (number | null)[]
  /** Trait en tirets (droite idéale, référence) */
  dashed?: boolean
}

/** Repère posé sur une catégorie : un changement de portée, par exemple. */
export type ChartMarker = {
  /** Rang de la catégorie */
  index: number
  /** Texte lu au survol et au clavier */
  label: string
}

/** Droite de référence horizontale d'un graphique : une moyenne, une médiane */
export type ChartReference = { label: string; value: number }

/** Valeur d'un axe tracée à une position en pixels de la zone de tracé. */
export type AxisTick = { position: number; label: string }

/** Marges de la zone de tracé, en unités du dessin. */
export type ChartMargin = { top: number; right: number; bottom: number; left: number }

/** Dimensions du dessin et de sa zone de tracé. */
export type ChartGeometry = {
  width: number
  height: number
  margin: ChartMargin
  /** Largeur et hauteur de la zone de tracé */
  plotWidth: number
  plotHeight: number
  /** Rapport de la hauteur du dessin à sa hauteur de référence : suit la taille du texte */
  scale: number
}

/** Élément de légende : une teinte par série, reprise sur les tracés. */
export type LegendItem = { key: string; label: string; index: number; dashed?: boolean }

/** Une ligne du tableau d'accompagnement. */
export type ChartTableRow = { key: string; cells: readonly string[] }

/** Propriétés du tableau d'accompagnement : les mêmes données que le dessin, en texte. */
export type ChartTableProps = {
  caption: string
  columns: readonly string[]
  rows: readonly ChartTableRow[]
}

/** Info-bulle au survol ou au focus : un titre et des lignes « série : valeur ». */
export type ChartTip = {
  /** Abscisse de l'ancrage dans la zone de tracé */
  x: number
  title: string
  lines: readonly string[]
}

/** Propriétés du cadre commun des graphiques. */
export type ChartFrameProps = {
  /** Nom du graphique, lu par les lecteurs d'écran et repris au-dessus du dessin */
  title: string
  /** Phrase qui dit ce que le graphique montre */
  description: string
  geometry: ChartGeometry
  /** Référence posée sur la boîte du dessin, dont la taille fixe la géométrie */
  canvasRef: RefObject<HTMLDivElement | null>
  xTicks: readonly AxisTick[]
  yTicks: readonly AxisTick[]
  xLabel: string
  yLabel: string
  legend: readonly LegendItem[]
  tip: ChartTip | null
  /** Marques du graphique, dans le repère de la zone de tracé */
  children: ReactNode
  /** Tableau d'accompagnement affiché sous le dessin */
  table: ChartTableProps
  /** Clavier : flèches, début, fin sur la zone de tracé */
  onKeyDown: (event: KeyboardEvent<SVGGElement>) => void
  /** Pointeur : abscisse dans la zone de tracé, ou `null` à la sortie */
  onPointer: (x: number | null) => void
  onFocusPlot: () => void
  onBlurPlot: () => void
}

/** Propriétés d'un graphique en lignes. */
export type LineChartProps = {
  title: string
  description: string
  categories: readonly string[]
  /** Étiquette d'une catégorie dans les axes, les info-bulles et le tableau */
  formatCategory: (category: string) => string
  series: readonly ChartSeries[]
  markers?: readonly ChartMarker[]
  xLabel: string
  yLabel: string
  /** Écriture d'une valeur dans l'axe, les info-bulles et le tableau ; par défaut, le nombre à la française */
  formatValue?: (value: number) => string
}

/** Propriétés d'un graphique en aires empilées. */
export type StackedAreaChartProps = Omit<LineChartProps, 'markers'>

/** Propriétés d'un graphique en barres groupées. */
export type BarChartProps = Omit<LineChartProps, 'markers'> & {
  /** Droites de référence horizontales (une moyenne) */
  references?: readonly ChartReference[]
}

/** Un point d'un nuage : abscisse en millisecondes, ordonnée en jours. */
export type ScatterPoint = { key: string; label: string; x: number; y: number }

/** Propriétés d'un nuage de points. */
export type ScatterChartProps = {
  title: string
  description: string
  points: readonly ScatterPoint[]
  references: readonly ChartReference[]
  formatX: (x: number) => string
  formatValue?: (value: number) => string
  xLabel: string
  yLabel: string
}
