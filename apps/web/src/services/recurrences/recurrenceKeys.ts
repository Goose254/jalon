/** Clés de cache des tickets récurrents : la liste d'un projet, et le journal de chaque récurrence sous elle. */
export const RECURRENCE_KEYS = {
  root: (projectId: string): readonly unknown[] => ['recurrences', projectId],
  runs: (projectId: string, recurrenceId: string): readonly unknown[] => [
    'recurrences',
    projectId,
    'runs',
    recurrenceId,
  ],
}
