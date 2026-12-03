/** Clés de cache de la recherche : le texte et les projets limitent chaque résultat. */
export const SEARCH_KEYS = {
  all: ['search'] as const,
  results: (query: string, projectIds: readonly string[], context?: string): readonly unknown[] => [
    'search',
    query,
    projectIds,
    context ?? null,
  ],
}
