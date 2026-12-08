// -- Imports internes --
import type { UpdateIssueBody } from './issue.schemas.js'
import type { ChangeRow, IssueFields, IssueView } from './issue.types.js'

export type FieldName =
  | 'title'
  | 'description'
  | 'type'
  | 'priority'
  | 'assignee'
  | 'parent'
  | 'dueDate'
  | 'startDate'
  | 'points'
  | 'epicColor'
  | 'sprint'
  | 'fixVersion'
  | 'labels'

/** Références résolues des champs qui en portent : le nom sert à l'historique, jamais à la décision. */
export type ResolvedRefs = {
  type?: { id: string; name: string }
  assignee?: { id: string; name: string } | null
  parent?: { id: string; name: string } | null
  sprint?: { id: string; name: string } | null
  fixVersion?: { id: string; name: string } | null
}

const sameLabels = (a: readonly string[], b: readonly string[]): boolean => {
  const keys = new Set(a.map((name) => name.toLowerCase()))

  return keys.size === b.length && b.every((name) => keys.has(name.toLowerCase()))
}

/** Champs du corps dont la valeur diffère de celle du ticket, dans l'ordre de l'historique. */
export const changedFields = (current: IssueView, body: UpdateIssueBody): FieldName[] => {
  const changed: FieldName[] = []
  if (body.title !== undefined && body.title !== current.title) {
    changed.push('title')
  }
  if (
    body.description !== undefined &&
    JSON.stringify(body.description) !== JSON.stringify(current.description)
  ) {
    changed.push('description')
  }
  if (body.typeId !== undefined && body.typeId !== current.type.id) {
    changed.push('type')
  }
  if (body.priority !== undefined && body.priority !== current.priority) {
    changed.push('priority')
  }
  if (body.assigneeId !== undefined && body.assigneeId !== (current.assignee?.id ?? null)) {
    changed.push('assignee')
  }
  if (body.parentId !== undefined && body.parentId !== (current.parent?.id ?? null)) {
    changed.push('parent')
  }
  if (body.dueDate !== undefined && body.dueDate !== current.dueDate) {
    changed.push('dueDate')
  }
  if (body.startDate !== undefined && body.startDate !== current.startDate) {
    changed.push('startDate')
  }
  if (body.points !== undefined && body.points !== current.points) {
    changed.push('points')
  }
  if (body.epicColor !== undefined && body.epicColor !== current.epicColor) {
    changed.push('epicColor')
  }
  if (body.sprintId !== undefined && body.sprintId !== (current.sprint?.id ?? null)) {
    changed.push('sprint')
  }
  if (body.fixVersionId !== undefined && body.fixVersionId !== (current.fixVersion?.id ?? null)) {
    changed.push('fixVersion')
  }
  if (body.labels !== undefined && !sameLabels(current.labels, body.labels)) {
    changed.push('labels')
  }

  return changed
}

/** Les champs scalaires à écrire pour les champs changés. */
export const toFields = (body: UpdateIssueBody, changed: readonly FieldName[]): IssueFields => ({
  ...(changed.includes('title') && body.title !== undefined ? { title: body.title } : {}),
  ...(changed.includes('description') && body.description !== undefined
    ? { description: body.description }
    : {}),
  ...(changed.includes('type') && body.typeId !== undefined ? { typeId: body.typeId } : {}),
  ...(changed.includes('priority') && body.priority !== undefined
    ? { priority: body.priority }
    : {}),
  ...(changed.includes('assignee') && body.assigneeId !== undefined
    ? { assigneeId: body.assigneeId }
    : {}),
  ...(changed.includes('parent') && body.parentId !== undefined ? { parentId: body.parentId } : {}),
  ...(changed.includes('dueDate') && body.dueDate !== undefined ? { dueDate: body.dueDate } : {}),
  ...(changed.includes('startDate') && body.startDate !== undefined
    ? { startDate: body.startDate }
    : {}),
  ...(changed.includes('points') && body.points !== undefined ? { points: body.points } : {}),
  ...(changed.includes('epicColor') && body.epicColor !== undefined
    ? { epicColor: body.epicColor }
    : {}),
  ...(changed.includes('sprint') && body.sprintId !== undefined ? { sprintId: body.sprintId } : {}),
  ...(changed.includes('fixVersion') && body.fixVersionId !== undefined
    ? { fixVersionId: body.fixVersionId }
    : {}),
})

/** Une ligne d'historique par champ changé : avant et après, la description en entier des deux côtés. */
export const buildChanges = (
  current: IssueView,
  body: UpdateIssueBody,
  resolved: ResolvedRefs,
  changed: readonly FieldName[],
): ChangeRow[] =>
  changed.map((field): ChangeRow => {
    switch (field) {
      case 'title':
        return { field, before: current.title, after: body.title ?? current.title }
      case 'description':
        return { field, before: current.description, after: body.description ?? null }
      case 'type':
        return {
          field,
          before: { id: current.type.id, name: current.type.name },
          after: resolved.type ?? null,
        }
      case 'priority':
        return { field, before: current.priority, after: body.priority ?? current.priority }
      case 'assignee':
        return {
          field,
          before: current.assignee && {
            id: current.assignee.id,
            name: current.assignee.displayName,
          },
          after: resolved.assignee ?? null,
        }
      case 'parent':
        return {
          field,
          before: current.parent && { id: current.parent.id, name: current.parent.key },
          after: resolved.parent ?? null,
        }
      case 'dueDate':
        return { field, before: current.dueDate, after: body.dueDate ?? null }
      case 'startDate':
        return { field, before: current.startDate, after: body.startDate ?? null }
      case 'points':
        return { field, before: current.points, after: body.points ?? null }
      case 'epicColor':
        return { field, before: current.epicColor, after: body.epicColor ?? null }
      case 'sprint':
        return {
          field,
          before: current.sprint && { id: current.sprint.id, name: current.sprint.name },
          after: resolved.sprint ?? null,
        }
      case 'fixVersion':
        return {
          field,
          before: current.fixVersion && {
            id: current.fixVersion.id,
            name: current.fixVersion.name,
          },
          after: resolved.fixVersion ?? null,
        }
      case 'labels':
        return { field, before: current.labels, after: body.labels ?? [] }
    }
  })
