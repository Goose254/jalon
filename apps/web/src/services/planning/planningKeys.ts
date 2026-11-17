// -- Imports internes --
import type { BacklogDepth } from '@/types/planning/backlog.types'
import type { BoardFilters } from '@/types/planning/board.types'

/** Clés de cache de la planification : tout ce qui touche un projet est sous `projects/<projet>/planning`. */
export const PLANNING_KEYS = {
  project: (projectId: string): readonly unknown[] => ['projects', projectId, 'planning'],
  boardAll: (projectId: string): readonly unknown[] => ['projects', projectId, 'planning', 'board'],
  board: (projectId: string, filters: BoardFilters): readonly unknown[] => [
    'projects',
    projectId,
    'planning',
    'board',
    filters,
  ],
  backlogAll: (projectId: string): readonly unknown[] => [
    'projects',
    projectId,
    'planning',
    'backlog',
  ],
  backlog: (projectId: string, depth: BacklogDepth): readonly unknown[] => [
    'projects',
    projectId,
    'planning',
    'backlog',
    depth,
  ],
  sprints: (projectId: string): readonly unknown[] => [
    'projects',
    projectId,
    'planning',
    'sprints',
  ],
  report: (projectId: string, sprintId: string): readonly unknown[] => [
    'projects',
    projectId,
    'planning',
    'report',
    sprintId,
  ],
  transitions: (projectId: string, issueId: string, version: number): readonly unknown[] => [
    'projects',
    projectId,
    'planning',
    'transitions',
    issueId,
    version,
  ],
}
