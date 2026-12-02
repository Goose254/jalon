/**
 * Clés de cache des assistants connectés. Ceux d'un compte administré vivent sous `admin` : une action de
 * l'administration (révoquer les sessions, désactiver) relit aussi la liste.
 */
export const ASSISTANT_KEYS = {
  all: ['assistants'] as const,
  mine: ['assistants', 'mine'] as const,
  ofUser: (userId: string): readonly unknown[] => ['admin', 'users', 'assistants', userId],
  request: (id: string): readonly unknown[] => ['assistants', 'request', id],
}
