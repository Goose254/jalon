// -- Imports bibliothèques --
import { ISSUE_PRIORITIES } from '@jalon/shared'
import type { IssuePriority } from '@jalon/shared'

/** La priorité de Jalon qui porte ce nom (sans tenir compte de la casse) ; `known` est faux pour un nom inconnu. */
export const mapPriority = (name: string | null): { priority: IssuePriority; known: boolean } => {
  const found = ISSUE_PRIORITIES.find((priority) => priority === name?.trim().toLowerCase())

  return found === undefined
    ? { priority: 'medium', known: name === null }
    : { priority: found, known: true }
}
