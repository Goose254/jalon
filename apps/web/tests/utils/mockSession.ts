import { keysValidInScope } from '@jalon/shared'
import { vi } from 'vitest'

/** Clés d'instance d'un administrateur. */
export const ADMIN_KEYS: string[] = [...keysValidInScope('instance')]

/** Réponses de GET /api/auth/me utilisées par les tests. */
export const ADMIN_ME = {
  id: 'a1',
  email: 'camille.laurent@example.com',
  displayName: 'Camille Laurent',
  isInstanceAdmin: true,
  instancePermissions: ADMIN_KEYS,
}

export const USER_ME = {
  id: 'u1',
  email: 'julien.moreau@example.com',
  displayName: 'Julien Moreau',
  isInstanceAdmin: false,
  instancePermissions: [] as string[],
}

/**
 * Remplace fetch : GET /api/auth/me répond avec `me` (ou 401 si null), POST /api/auth/logout répond 204 et
 * invalide la session. Renvoie le mock pour inspecter les appels.
 */
export const mockSessionFetch = (
  me: ((typeof ADMIN_ME | typeof USER_ME) & Record<string, unknown>) | null,
): ReturnType<typeof vi.fn> => {
  let current: ((typeof ADMIN_ME | typeof USER_ME) & Record<string, unknown>) | null = me
  const fetchMock = vi.fn(async (url: string, init?: RequestInit): Promise<Response> => {
    if (url === '/api/auth/logout' && init?.method === 'POST') {
      current = null

      return new Response(null, { status: 204 })
    }
    if (url === '/api/instance') {
      return new Response(
        JSON.stringify({
          configured: true,
          name: 'Jalon',
          timezone: 'Europe/Paris',
          dateFormat: 'long',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    }
    if (url === '/api/auth/me') {
      return current
        ? new Response(JSON.stringify(current), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        : new Response('{}', { status: 401, headers: { 'content-type': 'application/json' } })
    }

    return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fetchMock)

  return fetchMock
}
