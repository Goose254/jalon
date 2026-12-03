import type { Backlog, BacklogGroup } from '@/types/planning/backlog.types'
import type { Board, BoardColumn } from '@/types/planning/board.types'
import type { PlanningIssue } from '@/types/planning/planning.types'
import type { Sprint } from '@/types/planning/sprints.types'

export const card = (
  id: string,
  status: string,
  over: Partial<PlanningIssue> = {},
): PlanningIssue => ({
  id,
  key: id.toUpperCase(),
  number: 1,
  projectId: 'p1',
  type: { id: 't1', name: 'Tâche', icon: 'task', color: 'blue', isEpic: false, isSubtask: false },
  status: { id: status, name: status, category: 'todo' },
  priority: 'medium',
  title: `Ticket ${id}`,
  assignee: null,
  parent: null,
  labels: [],
  version: 1,
  rank: id,
  points: null,
  sprint: null,
  subtaskCount: 0,
  subtaskDone: 0,
  ...over,
})

export const column = (status: string, issues: PlanningIssue[]): BoardColumn => ({
  status: { id: status, name: status, category: 'todo', position: 1, wipLimit: null },
  issues,
  total: issues.length,
  points: issues.reduce((sum, issue) => sum + (issue.points ?? 0), 0),
  beyond: 0,
  wipCount: issues.length,
  older: 0,
})

export const board = (columns: BoardColumn[]): Board => ({
  sprintsEnabled: false,
  wipLimitsBlocking: false,
  doneWindowDays: 14,
  doneBefore: '2026-11-19',
  sprint: null,
  columns,
})

export const sprint = (id: string, state: Sprint['state'] = 'planned'): Sprint => ({
  id,
  name: `Sprint ${id}`,
  goal: '',
  state,
  position: 1,
  startDate: null,
  endDate: null,
  startedAt: null,
  completedAt: null,
  totals: { issues: 0, points: 0, doneIssues: 0, donePoints: 0 },
})

export const group = (
  id: string | null,
  issues: PlanningIssue[],
  over: Partial<BacklogGroup> = {},
): BacklogGroup => ({
  id,
  kind: id === null ? 'backlog' : 'sprint',
  sprint: id === null ? null : sprint(id),
  issues,
  total: issues.length,
  points: issues.reduce((sum, issue) => sum + (issue.points ?? 0), 0),
  nextCursor: null,
  ...over,
})

export const backlog = (groups: BacklogGroup[]): Backlog => ({ sprintsEnabled: true, groups })
