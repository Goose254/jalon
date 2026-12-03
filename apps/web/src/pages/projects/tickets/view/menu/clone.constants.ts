// -- Imports internes --
import type { CopyOptions } from '@/types/issues/actions.types'

/** Ce que la copie reprend au départ : ce qui décrit le travail, pas ce qui engage des personnes ou des fichiers. */
export const CLONE_DEFAULTS: CopyOptions = {
  labels: true,
  assignee: false,
  epic: true,
  sprint: false,
  version: false,
  points: true,
  subtasks: true,
  links: false,
  attachments: false,
  watchers: false,
}

/** Options proposées, dans l'ordre de la fenêtre. */
export const CLONE_OPTIONS: readonly (keyof CopyOptions)[] = [
  'labels',
  'assignee',
  'epic',
  'sprint',
  'version',
  'points',
  'subtasks',
  'links',
  'attachments',
  'watchers',
]
