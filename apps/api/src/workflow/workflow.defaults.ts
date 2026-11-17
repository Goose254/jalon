// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

/** Types créés avec chaque projet : le premier est un epic, seul type qui peut être parent. */
export const DEFAULT_TYPES = [
  { name: 'Epic', icon: 'epic', color: 'violet', isEpic: true },
  { name: 'Story', icon: 'story', color: 'green', isEpic: false },
  { name: 'Tâche', icon: 'task', color: 'blue', isEpic: false },
  { name: 'Bug', icon: 'bug', color: 'red', isEpic: false },
] as const

/** Statuts créés avec chaque projet, dans l'ordre d'affichage. */
export const DEFAULT_STATUSES: readonly { name: string; category: IssueStatusCategory }[] = [
  { name: 'À faire', category: 'todo' },
  { name: 'En cours', category: 'in_progress' },
  { name: 'Examiner', category: 'in_progress' },
  { name: 'Terminé', category: 'done' },
]
