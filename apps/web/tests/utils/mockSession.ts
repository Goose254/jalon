import { vi } from 'vitest'

/** Réponses de GET /api/auth/me utilisées par les tests. */
export const ADMIN_ME = {
  id: 'a1',
  email: 'camille.laurent@example.com',
  displayName: 'Camille Laurent',
  isInstanceAdmin: true,
}

export const USER_ME = {
  id: 'u1',
  email: 'julien.moreau@example.com',
  displayName: 'Julien Moreau',
  isInstanceAdmin: false,
}

/**
 * Remplace fetch : GET /api/auth/me répond avec `me` (ou 401 si null), POST /api/auth/logout répond 204 et
 * invalide la session. Renvoie le mock pour inspecter les appels.
 */
export const mockSessionFetch = (me: typeof ADMIN_ME | null): ReturnType<typeof vi.fn> => {
  let current: typeof ADMIN_ME | null = me
  const fetchMock = vi.fn(async (url: string, init?: RequestInit): Promise<Response> => {
    if (url === '/api/auth/logout' && init?.method === 'POST') {
      current = null

      return new Response(null, { status: 204 })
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
