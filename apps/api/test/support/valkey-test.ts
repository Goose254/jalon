import type { Redis } from 'ioredis'

/**
 * Vide la base Valkey de test : la base 15 par défaut, ou celle de `TEST_VALKEY_DATABASE` (9 à 15) quand
 * deux suites tournent en même temps. Toute autre base est refusée : jamais la base de développement.
 */
export const flushTestValkey = async (client: Redis): Promise<void> => {
  const expected = Number(process.env['TEST_VALKEY_DATABASE'] ?? '15')
  if (!(expected >= 9 && expected <= 15) || client.options.db !== expected) {
    throw new Error(`Les tests ne vident que la base Valkey ${expected}.`)
  }
  await client.flushdb()
}
