// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

/** Types créés avec chaque projet : le premier est un epic, le dernier une sous-tâche, qui a toujours un parent. */
export const DEFAULT_TYPES = [
  { name: 'Epic', icon: 'epic', color: 'violet', isEpic: true, isSubtask: false },
  { name: 'Story', icon: 'story', color: 'green', isEpic: false, isSubtask: false },
  { name: 'Tâche', icon: 'task', color: 'blue', isEpic: false, isSubtask: false },
  { name: 'Bug', icon: 'bug', color: 'red', isEpic: false, isSubtask: false },
  { name: 'Sous-tâche', icon: 'subtask', color: 'grey', isEpic: false, isSubtask: true },
] as const

/** Statuts créés avec chaque projet, dans l'ordre d'affichage. */
export const DEFAULT_STATUSES: readonly { name: string; category: IssueStatusCategory }[] = [
  { name: 'À faire', category: 'todo' },
  { name: 'En cours', category: 'in_progress' },
  { name: 'Examiner', category: 'in_progress' },
  { name: 'Terminé', category: 'done' },
]
