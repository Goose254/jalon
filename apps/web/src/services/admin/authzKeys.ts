/** Clés de cache des accès : toutes sous `admin`, donc invalidées avec le reste de l'administration. */
export const AUTHZ_KEYS = {
  roles: ['admin', 'roles'] as const,
  permissions: ['admin', 'permissions'] as const,
  groups: ['admin', 'groups', 'list'] as const,
  group: (id: string): readonly unknown[] => ['admin', 'groups', 'detail', id],
  grants: ['admin', 'grants'] as const,
  projects: ['admin', 'projects'] as const,
}
