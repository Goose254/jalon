import type { Redis } from 'ioredis'

/** Vide la base Valkey de test (numéro 15, réservée à la suite) ; refuse toute autre base. */
export const flushTestValkey = async (client: Redis): Promise<void> => {
  if (client.options.db !== 15) {
    throw new Error('Les tests ne vident que la base Valkey 15.')
  }
  await client.flushdb()
}
