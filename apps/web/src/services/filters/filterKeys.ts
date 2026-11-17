/** Clés de cache des filtres enregistrés : tous sous `filters`, pour invalider d'un geste. */
export const FILTER_KEYS = {
  all: ['filters'] as const,
  list: (projectId: string | null): readonly unknown[] => ['filters', 'list', projectId],
}
