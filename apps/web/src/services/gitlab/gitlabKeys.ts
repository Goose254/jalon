/** Clés de cache du lien avec GitLab : les connexions de l'instance, puis tout ce qui touche un projet sous `gitlab/<projet>`. */
export const GITLAB_KEYS = {
  all: ['gitlab'] as const,
  connections: ['gitlab', 'connections'] as const,
  project: (projectId: string): readonly unknown[] => ['gitlab', projectId],
  choices: (projectId: string): readonly unknown[] => ['gitlab', projectId, 'choices'],
  links: (projectId: string): readonly unknown[] => ['gitlab', projectId, 'links'],
  health: (projectId: string, linkId: string): readonly unknown[] => [
    'gitlab',
    projectId,
    'health',
    linkId,
  ],
  automations: (projectId: string): readonly unknown[] => ['gitlab', projectId, 'automations'],
  deadEvents: (projectId: string): readonly unknown[] => ['gitlab', projectId, 'dead-events'],
  development: (projectId: string, number: number): readonly unknown[] => [
    'gitlab',
    projectId,
    'development',
    number,
  ],
}
