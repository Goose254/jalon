// -- Imports internes --
import type { BoardLane, LaneLabels } from '@/pages/projects/board/board.types'
import type { BoardColumn, BoardLaneMode } from '@/types/planning/board.types'
import type { PlanningIssue } from '@/types/planning/planning.types'

/** Identifiant de cellule déposable : une colonne dans une ligne. */
export const cellId = (laneKey: string, statusId: string): string => `cell:${laneKey}:${statusId}`

/** Statut d'une cellule déposable ; nul pour tout autre identifiant. */
export const statusOfCell = (id: string): string | null => {
  const parts: string[] = id.split(':')

  return parts[0] === 'cell' && parts.length === 3 ? (parts[2] ?? null) : null
}

type Group = { key: string; label: string; issues: PlanningIssue[] }

const groupOf = (
  issue: PlanningIssue,
  mode: BoardLaneMode,
  labels: LaneLabels,
): { key: string; label: string } => {
  if (mode === 'epic') {
    return issue.parent === null
      ? { key: 'none', label: labels.noEpic }
      : { key: issue.parent.id, label: `${issue.parent.key} ${issue.parent.title}` }
  }

  return issue.assignee === null
    ? { key: 'none', label: labels.unassigned }
    : { key: issue.assignee.id, label: issue.assignee.displayName }
}

const toLane = (
  key: string,
  label: string,
  columns: readonly BoardColumn[],
  issues: readonly PlanningIssue[],
): BoardLane => {
  const cards: Record<string, PlanningIssue[]> = {}
  columns.forEach((column: BoardColumn): void => {
    cards[column.status.id] = issues.filter(
      (issue: PlanningIssue): boolean => issue.status.id === column.status.id,
    )
  })

  return { key, label, cards, count: issues.length }
}

/**
 * Répartit les cartes du tableau en lignes. Sans regroupement, une seule ligne les porte toutes ; sinon une
 * ligne par epic ou par personne, triées par nom, la ligne « sans valeur » en dernier.
 */
export const buildLanes = (
  columns: readonly BoardColumn[],
  mode: BoardLaneMode,
  labels: LaneLabels,
): BoardLane[] => {
  const all: PlanningIssue[] = columns.flatMap(
    (column: BoardColumn): PlanningIssue[] => column.issues,
  )
  if (mode === 'none') {
    return [toLane('all', '', columns, all)]
  }
  const groups: Map<string, Group> = new Map()
  for (const issue of all) {
    const { key, label } = groupOf(issue, mode, labels)
    const group: Group = groups.get(key) ?? { key, label, issues: [] }
    group.issues.push(issue)
    groups.set(key, group)
  }

  return [...groups.values()]
    .sort((a: Group, b: Group): number =>
      a.key === 'none' ? 1 : b.key === 'none' ? -1 : a.label.localeCompare(b.label, 'fr'),
    )
    .map((group: Group): BoardLane => toLane(group.key, group.label, columns, group.issues))
}
