/** Clés de cache des données du compte connecté. */
export const ACCOUNT_KEYS = {
  all: ['account'] as const,
  security: ['account', 'security'] as const,
  profile: ['account', 'profile'] as const,
  identity: ['account', 'identity'] as const,
  passkeys: ['account', 'passkeys'] as const,
  sessions: ['account', 'sessions'] as const,
}
