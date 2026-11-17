// -- Imports internes --
import type { ProjectStateFilter } from '@/types/projects/projects.types'

/** Clés de cache des projets : toutes sous `projects`, pour invalider d'un seul geste. */
export const PROJECT_KEYS = {
  all: ['projects'] as const,
  list: (state: ProjectStateFilter): readonly unknown[] => ['projects', 'list', state],
  detail: (id: string): readonly unknown[] => ['projects', 'detail', id],
  members: (id: string): readonly unknown[] => ['projects', 'members', id],
  people: (id: string, text: string): readonly unknown[] => ['projects', 'people', id, text],
  roles: (id: string): readonly unknown[] => ['projects', 'roles', id],
}
