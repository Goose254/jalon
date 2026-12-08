// -- Imports internes --
import type { CopyOptions } from './clone.schemas.js'
import type { CreateIssueBody } from '../../issues/issue.schemas.js'
import type { IssueView } from '../../issues/issue.types.js'

/** Une valeur de champ personnalisé servie, au format que la création accepte : les choix par identifiant. */
const asInput = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(asInput)
  }
  if (typeof value === 'object' && value !== null && 'id' in value) {
    return (value as { id: unknown }).id
  }

  return value
}

/** Les valeurs des champs personnalisés du ticket, prêtes à être écrites sur sa copie. */
export const customInput = (custom: IssueView['custom']): Record<string, unknown> =>
  Object.fromEntries(Object.entries(custom).map(([key, value]) => [key, asInput(value)]))

/**
 * Le corps de création de la copie de `source` : la description, les champs, la priorité et la couleur d'un epic
 * toujours, le reste selon `copy`. Une sous-tâche garde son parent, sans quoi elle ne serait plus une sous-tâche.
 */
export const cloneBody = (
  source: IssueView,
  title: string,
  copy: CopyOptions,
  parentId: string | null = null,
): CreateIssueBody => ({
  typeId: source.type.id,
  title,
  ...(source.description === null ? {} : { description: source.description }),
  priority: source.priority,
  ...(source.dueDate === null ? {} : { dueDate: source.dueDate }),
  ...(source.startDate === null ? {} : { startDate: source.startDate }),
  ...(source.epicColor === null ? {} : { epicColor: source.epicColor }),
  custom: customInput(source.custom) as CreateIssueBody['custom'],
  ...(copy.labels === true ? { labels: source.labels } : {}),
  ...(copy.assignee === true && source.assignee !== null ? { assigneeId: source.assignee.id } : {}),
  ...(copy.points === true && source.points !== null ? { points: source.points } : {}),
  ...(parentId !== null
    ? { parentId }
    : source.type.isSubtask
      ? source.parent === null
        ? {}
        : { parentId: source.parent.id }
      : copy.epic === true && source.parent !== null
        ? { parentId: source.parent.id }
        : {}),
  ...(copy.sprint === true && source.sprint !== null && source.sprint.state !== 'closed'
    ? { sprintId: source.sprint.id }
    : {}),
  ...(copy.version === true && source.fixVersion !== null && source.fixVersion.state !== 'archived'
    ? { fixVersionId: source.fixVersion.id }
    : {}),
})
