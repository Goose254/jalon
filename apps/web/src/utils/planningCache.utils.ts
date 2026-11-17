// -- Imports internes --
import type { Backlog, BacklogGroup } from '@/types/planning/backlog.types'
import type { Board, BoardColumn } from '@/types/planning/board.types'
import type { PlanningIssue, RankPlacement } from '@/types/planning/planning.types'

const pointsOf = (issue: PlanningIssue): number => issue.points ?? 0

/** Insère à l'index donné, borné à la longueur de la liste. */
const insertAt = <Item>(list: readonly Item[], index: number, item: Item): Item[] => {
  const at: number = Math.max(0, Math.min(index, list.length))

  return [...list.slice(0, at), item, ...list.slice(at)]
}

/**
 * Place d'une carte déposée sur une cible : `ids` sont les tickets de la liste visée dans l'ordre, `overId`
 * le ticket survolé (nul pour le fond de la liste) et `after` dit si le dépôt tombe sous la moitié de ce ticket.
 * `index` est la place dans la liste privée de la carte déplacée.
 */
export const dropPlacement = (
  ids: readonly string[],
  activeId: string,
  overId: string | null,
  after: boolean,
): { index: number; placement: RankPlacement } => {
  const rest: string[] = ids.filter((id: string): boolean => id !== activeId)
  const position: number = overId === null ? -1 : rest.indexOf(overId)
  if (overId === null || position < 0) {
    return { index: rest.length, placement: { at: 'bottom' } }
  }

  return after
    ? { index: position + 1, placement: { after: overId } }
    : { index: position, placement: { before: overId } }
}

/** Le tableau avec la carte retirée de sa colonne et posée dans celle du statut visé, à l'index donné. */
export const moveCardInBoard = (
  board: Board,
  issueId: string,
  statusId: string,
  index: number,
): Board => {
  const source: BoardColumn | undefined = board.columns.find((column: BoardColumn): boolean =>
    column.issues.some((issue: PlanningIssue): boolean => issue.id === issueId),
  )
  const target: BoardColumn | undefined = board.columns.find(
    (column: BoardColumn): boolean => column.status.id === statusId,
  )
  const card: PlanningIssue | undefined = source?.issues.find(
    (issue: PlanningIssue): boolean => issue.id === issueId,
  )
  if (source === undefined || target === undefined || card === undefined) {
    return board
  }
  const moved: PlanningIssue = {
    ...card,
    status: { id: target.status.id, name: target.status.name, category: target.status.category },
  }
  const without = (column: BoardColumn): PlanningIssue[] =>
    column.issues.filter((issue: PlanningIssue): boolean => issue.id !== issueId)

  return {
    ...board,
    columns: board.columns.map((column: BoardColumn): BoardColumn => {
      if (column === source && column === target) {
        return { ...column, issues: insertAt(without(column), index, moved) }
      }
      if (column === source) {
        return {
          ...column,
          issues: without(column),
          total: column.total - 1,
          points: column.points - pointsOf(card),
        }
      }
      if (column === target) {
        return {
          ...column,
          issues: insertAt(column.issues, index, moved),
          total: column.total + 1,
          points: column.points + pointsOf(card),
        }
      }

      return column
    }),
  }
}

/** Le tableau avec la carte remplacée par la copie du serveur. */
export const replaceCard = (board: Board, issue: PlanningIssue): Board => ({
  ...board,
  columns: board.columns.map((column: BoardColumn): BoardColumn =>
    column.issues.some((candidate: PlanningIssue): boolean => candidate.id === issue.id)
      ? {
          ...column,
          issues: column.issues.map((candidate: PlanningIssue): PlanningIssue =>
            candidate.id === issue.id ? issue : candidate,
          ),
        }
      : column,
  ),
})

/** Le backlog avec le ticket retiré de son groupe et posé dans le groupe visé (nul pour le backlog), à l'index donné. */
export const moveRowInBacklog = (
  backlog: Backlog,
  issueId: string,
  groupId: string | null,
  index: number,
): Backlog => {
  const source: BacklogGroup | undefined = backlog.groups.find((group: BacklogGroup): boolean =>
    group.issues.some((issue: PlanningIssue): boolean => issue.id === issueId),
  )
  const target: BacklogGroup | undefined = backlog.groups.find(
    (group: BacklogGroup): boolean => group.id === groupId,
  )
  const row: PlanningIssue | undefined = source?.issues.find(
    (issue: PlanningIssue): boolean => issue.id === issueId,
  )
  if (source === undefined || target === undefined || row === undefined) {
    return backlog
  }
  const moved: PlanningIssue = {
    ...row,
    sprint:
      target.sprint === null
        ? null
        : { id: target.sprint.id, name: target.sprint.name, state: target.sprint.state },
  }
  const without = (group: BacklogGroup): PlanningIssue[] =>
    group.issues.filter((issue: PlanningIssue): boolean => issue.id !== issueId)

  return {
    ...backlog,
    groups: backlog.groups.map((group: BacklogGroup): BacklogGroup => {
      if (group === source && group === target) {
        return { ...group, issues: insertAt(without(group), index, moved) }
      }
      if (group === source) {
        return {
          ...group,
          issues: without(group),
          total: group.total - 1,
          points: group.points - pointsOf(row),
        }
      }
      if (group === target) {
        return {
          ...group,
          issues: insertAt(group.issues, index, moved),
          total: group.total + 1,
          points: group.points + pointsOf(row),
        }
      }

      return group
    }),
  }
}

/** Le backlog avec le ticket remplacé par la copie du serveur. */
export const replaceRow = (backlog: Backlog, issue: PlanningIssue): Backlog => ({
  ...backlog,
  groups: backlog.groups.map((group: BacklogGroup): BacklogGroup =>
    group.issues.some((candidate: PlanningIssue): boolean => candidate.id === issue.id)
      ? {
          ...group,
          issues: group.issues.map((candidate: PlanningIssue): PlanningIssue =>
            candidate.id === issue.id ? issue : candidate,
          ),
        }
      : group,
  ),
})
