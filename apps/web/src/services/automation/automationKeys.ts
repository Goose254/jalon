/** Clés de cache des règles d'automatisation : la liste d'un projet, et le journal de chaque règle sous elle. */
export const AUTOMATION_KEYS = {
  root: (projectId: string): readonly unknown[] => ['automation', projectId],
  runs: (projectId: string, ruleId: string): readonly unknown[] => [
    'automation',
    projectId,
    'runs',
    ruleId,
  ],
}
