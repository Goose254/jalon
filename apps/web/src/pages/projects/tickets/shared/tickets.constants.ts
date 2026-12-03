// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'

/** Tracés des icônes de type sur une grille de 24 px ; un type au jeton inconnu prend le tracé neutre. */
export const TYPE_ICON_PATHS: Record<string, string> = {
  epic: 'M13 3L5 13h6l-1 8 8-10h-6z',
  story: 'M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z',
  task: 'M5 5h14v14H5zM8.5 12l2.5 2.5L16 9.5',
  subtask: 'M6 5v8a3 3 0 0 0 3 3h9M14 12l4 4-4 4',
  bug: 'M12 8a4 4 0 0 1 4 4v3a4 4 0 0 1-8 0v-3a4 4 0 0 1 4-4zM9 8l-2-3M15 8l2-3M8 12H4M16 12h4M8.5 17L5 19M15.5 17l3.5 2',
}

export const TYPE_ICON_FALLBACK: string = 'M5 5h14v14H5z'

/** Couleur d'un type : le jeton du projet se replie sur les couleurs de statut du thème. */
export const TYPE_COLOR_VARIABLES: Record<string, string> = {
  violet: 'var(--jl-link)',
  green: 'var(--jl-ok-text)',
  blue: 'var(--jl-info-text)',
  red: 'var(--jl-danger-text)',
  orange: 'var(--jl-accent-text)',
  yellow: 'var(--jl-warn-text)',
}

export const TYPE_COLOR_FALLBACK: string = 'var(--jl-muted)'

/** Tracés des repères de priorité : chevrons vers le haut ou le bas, ou tiret au milieu. */
export const PRIORITY_PATHS: Record<string, string> = {
  lowest: 'M6 7l6 5 6-5M6 13l6 5 6-5',
  low: 'M6 10l6 5 6-5',
  medium: 'M5 9h14M5 15h14',
  high: 'M6 14l6-5 6 5',
  highest: 'M6 11l6-5 6 5M6 17l6-5 6 5',
}

/** Ton de la pastille de statut selon la catégorie du statut. */
export const CATEGORY_TONE: Record<IssueStatusCategory, StatusTone> = {
  todo: 'neutral',
  in_progress: 'info',
  done: 'ok',
}
