// -- Imports internes --
import type { IssuePriority } from '@jalon/shared'

import type { BulkForm, BulkKind } from '@/pages/projects/tickets/bulk/bulk.types'
import type { BulkActionInput } from '@/types/issues/actions.types'

/** Actions proposées par la barre, dans l'ordre. */
export const BULK_KINDS: readonly BulkKind[] = [
  'status',
  'assignee',
  'labels',
  'priority',
  'sprint',
  'version',
  'epic',
  'watch',
  'unwatch',
  'archive',
  'restore',
  'delete',
]

export const EMPTY_FORM: BulkForm = { value: '', add: '', remove: '', confirmSubtasks: false }

/** Les noms d'une saisie séparée par des virgules : rognés, sans doublon à la casse près. */
export const namesOf = (text: string): string[] => {
  const seen = new Set<string>()

  return text
    .split(',')
    .map((name: string): string => name.trim())
    .filter((name: string): boolean => {
      const known: boolean = name === '' || seen.has(name.toLowerCase())
      seen.add(name.toLowerCase())

      return !known
    })
}

/** Le corps de l'action pour les saisies de la fenêtre ; nul tant qu'il manque un choix obligatoire. */
export const buildAction = (kind: BulkKind, form: BulkForm): BulkActionInput | null => {
  const choice: string | null = form.value === '' ? null : form.value
  switch (kind) {
    case 'status':
      return choice === null
        ? null
        : { kind, statusId: choice, ...(form.confirmSubtasks ? { confirmSubtasks: true } : {}) }
    case 'assignee':
      return { kind, assigneeId: choice }
    case 'labels': {
      const add: string[] = namesOf(form.add)
      const remove: string[] = namesOf(form.remove)

      return add.length === 0 && remove.length === 0 ? null : { kind, add, remove }
    }
    case 'priority':
      return choice === null ? null : { kind, priority: choice as IssuePriority }
    case 'sprint':
      return { kind, sprintId: choice }
    case 'version':
      return { kind, versionId: choice }
    case 'epic':
      return { kind, epicId: choice }
    case 'delete':
    case 'archive':
    case 'restore':
    case 'watch':
    case 'unwatch':
      return { kind }
  }
}
