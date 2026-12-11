/** Clés de cache du suivi du temps : le temps d'un ticket, et le rapport d'un projet par paramètres. */
export const TIME_KEYS = {
  tickets: (projectId: string): readonly unknown[] => ['projects', projectId, 'time'],
  ticket: (projectId: string, number: number): readonly unknown[] => [
    'projects',
    projectId,
    'time',
    number,
  ],
  report: (projectId: string, params: unknown): readonly unknown[] => [
    'projects',
    projectId,
    'reports',
    'time',
    params,
  ],
  reports: (projectId: string): readonly unknown[] => ['projects', projectId, 'reports', 'time'],
}
