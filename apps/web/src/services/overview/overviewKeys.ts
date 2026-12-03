/** Clés de cache de l'accueil, du flux d'activité et des rapports. */
export const OVERVIEW_KEYS = {
  home: ['overview', 'home'] as const,
  recents: ['overview', 'recents'] as const,
  activity: (projectId: string | null, filters: unknown): readonly unknown[] => [
    'overview',
    'activity',
    projectId,
    filters,
  ],
  reports: (projectId: string): readonly unknown[] => ['projects', projectId, 'reports'],
  report: (projectId: string, name: string, params: unknown): readonly unknown[] => [
    'projects',
    projectId,
    'reports',
    name,
    params,
  ],
}
