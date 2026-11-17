/** Clés de cache de l'annuaire. */
export const DIRECTORY_KEYS = {
  users: (q: string): readonly unknown[] => ['directory', 'users', q],
  groups: (q: string): readonly unknown[] => ['directory', 'groups', q],
}
