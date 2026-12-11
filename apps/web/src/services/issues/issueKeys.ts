// -- Imports internes --
import type { IssueFilters } from '@/types/issues/issues.types'

/** Clés de cache des tickets : tout ce qui touche un projet est sous `issues/<projet>`, pour invalider d'un geste. */
export const ISSUE_KEYS = {
  all: ['issues'] as const,
  project: (projectId: string): readonly unknown[] => ['issues', projectId],
  list: (projectId: string, filters: IssueFilters): readonly unknown[] => [
    'issues',
    projectId,
    'list',
    filters,
  ],
  detail: (projectId: string, number: number): readonly unknown[] => [
    'issues',
    projectId,
    'detail',
    number,
  ],
  transitions: (projectId: string, number: number): readonly unknown[] => [
    'issues',
    projectId,
    'detail',
    number,
    'transitions',
  ],
  history: (projectId: string, number: number): readonly unknown[] => [
    'issues',
    projectId,
    'detail',
    number,
    'history',
  ],
  comments: (projectId: string, number: number): readonly unknown[] => [
    'issues',
    projectId,
    'detail',
    number,
    'comments',
  ],
  attachments: (projectId: string, number: number): readonly unknown[] => [
    'issues',
    projectId,
    'detail',
    number,
    'attachments',
  ],
  links: (projectId: string, number: number): readonly unknown[] => [
    'issues',
    projectId,
    'detail',
    number,
    'links',
  ],
  citedPages: (projectId: string, number: number): readonly unknown[] => [
    'issues',
    projectId,
    'detail',
    number,
    'cited-pages',
  ],
  /** Le calendrier d'une période : sous le projet, ou sous les listes sur tous les projets pour le calendrier personnel. */
  calendar: (projectId: string | null, request: unknown): readonly unknown[] =>
    projectId === null
      ? ['issues', 'cross', 'calendar', request]
      : ['issues', projectId, 'calendar', request],
  calendarAll: (projectId: string | null): readonly unknown[] =>
    projectId === null ? ['issues', 'cross', 'calendar'] : ['issues', projectId, 'calendar'],
  cross: ['issues', 'cross'] as const,
  crossList: (filters: IssueFilters): readonly unknown[] => ['issues', 'cross', 'list', filters],
  byKey: (key: string): readonly unknown[] => ['issues', 'key', key],
}

/** Clés de cache des définitions d'un projet : types, statuts, transitions et champs personnalisés. */
export const DEFINITION_KEYS = {
  workflow: (projectId: string): readonly unknown[] => ['definitions', projectId, 'workflow'],
  fields: (projectId: string): readonly unknown[] => ['definitions', projectId, 'fields'],
}
