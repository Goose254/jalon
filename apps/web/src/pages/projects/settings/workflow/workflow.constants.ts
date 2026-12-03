// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'

/** Ton de la pastille de chaque catégorie de statut ; le libellé en toutes lettres la double toujours. */
export const CATEGORY_TONES: Record<IssueStatusCategory, StatusTone> = {
  todo: 'neutral',
  in_progress: 'info',
  done: 'ok',
}

/** Icônes proposées pour un type de ticket, avec la clé de leur nom ; la première est celle d'un nouveau type. */
export const TYPE_ICON_KEYS = {
  task: 'workflow.types.icons.task',
  story: 'workflow.types.icons.story',
  bug: 'workflow.types.icons.bug',
  epic: 'workflow.types.icons.epic',
  subtask: 'workflow.types.icons.subtask',
  improvement: 'workflow.types.icons.improvement',
  question: 'workflow.types.icons.question',
} as const

/** Couleurs proposées pour un type de ticket, avec la clé de leur nom ; la première est celle d'un nouveau type. */
export const TYPE_COLOR_KEYS = {
  blue: 'workflow.types.colors.blue',
  green: 'workflow.types.colors.green',
  red: 'workflow.types.colors.red',
  amber: 'workflow.types.colors.amber',
  orange: 'workflow.types.colors.orange',
  violet: 'workflow.types.colors.violet',
  grey: 'workflow.types.colors.grey',
} as const

/** Tracés des icônes de type sur une grille de 24 px, dessinés au trait. */
export const TYPE_ICON_PATHS: Record<string, string> = {
  epic: 'M13 3L5 13h6l-1 8 8-10h-6z',
  story: 'M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z',
  task: 'M5 5h14v14H5zM9 12l2.5 2.5L15.5 10',
  bug: 'M12 8a4 4 0 0 1 4 4v3a4 4 0 0 1-8 0v-3a4 4 0 0 1 4-4zM9 6l1.5 2M15 6l-1.5 2M4 12h4M16 12h4M5 18l3-2M19 18l-3-2',
  subtask: 'M6 5v8a3 3 0 0 0 3 3h9M14 12l4 4-4 4',
  improvement: 'M12 20V6M6 12l6-6 6 6',
  question:
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01',
}

/** Tracé d'une icône inconnue : un cercle plein de repère. */
export const UNKNOWN_ICON_PATH: string = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'
