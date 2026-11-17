// -- Imports internes --
import type { RoadmapZoom } from '@/pages/projects/roadmap/roadmap.types'

/** Largeur d'un mois, en rem, selon l'échelle : un trimestre ou un an tient dans une fenêtre ordinaire. */
export const MONTH_REM: Record<RoadmapZoom, number> = { quarter: 12, year: 4 }

/** Nombre de mois qu'une période ne dépasse pas : au-delà, la période se resserre autour d'aujourd'hui. */
export const MAX_MONTHS: number = 60

/** Période minimale, en mois : une feuille de route à une date n'est pas une ligne de temps d'un mois. */
export const MIN_MONTHS: number = 12

/** Largeur approchée d'un caractère d'étiquette de version, en rem, pour ranger les étiquettes sur plusieurs rangées. */
export const FLAG_CHAR_REM: number = 0.6

/** Largeur du repère d'une version avant son texte, en rem. */
export const FLAG_PAD_REM: number = 1.25

/** Largeur minimale d'une barre, en mois : un epic d'un jour reste visible et cliquable. */
export const MIN_BAR_MONTHS: number = 0.12

/** Largeur de la colonne des noms, en rem : elle reste collée à gauche quand la ligne de temps défile. */
export const LABEL_REM: number = 13
