import { vi } from 'vitest'

const realFetch: typeof fetch = globalThis.fetch

/** Rend à fetch sa vraie valeur ; les autres globales du fichier de mise en place restent en place. */
export const restoreApi = (): void => {
  vi.stubGlobal('fetch', realFetch)
}

/** Réponse d'un faux point d'accès : un corps JSON (200 par défaut) ou un statut et un corps. */
export type MockReply = { status?: number; body?: unknown }

/** Faux point d'accès : reçoit l'URL (avec sa requête) et le corps JSON envoyé. */
export type MockHandler = (url: URL, body: unknown) => MockReply

const json = (reply: MockReply): Response =>
  reply.status === 204
    ? new Response(null, { status: 204 })
    : new Response(JSON.stringify(reply.body ?? {}), {
        status: reply.status ?? 200,
        headers: { 'content-type': 'application/json' },
      })

/** État de l'instance de tous les essais, sauf un essai qui le simule autrement : installée. */
const INSTANCE_ROUTE: MockHandler = () => ({
  body: { configured: true, name: 'Jalon', timezone: 'Europe/Paris', dateFormat: 'long' },
})

/**
 * Remplace fetch : chaque clé « MÉTHODE /chemin » (sans la requête) renvoie la réponse de son gestionnaire ;
 * un chemin inconnu répond 404. Renvoie le mock pour inspecter les appels.
 */
export const mockApi = (routes: Record<string, MockHandler>): ReturnType<typeof vi.fn> => {
  const fetchMock = vi.fn(async (input: string, init?: RequestInit): Promise<Response> => {
    const url: URL = new URL(input, 'http://localhost')
    const key: string = `${init?.method ?? 'GET'} ${url.pathname}`
    const handler: MockHandler | undefined =
      routes[key] ?? (key === 'GET /api/instance' ? INSTANCE_ROUTE : undefined)
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined

    return handler ? json(handler(url, body)) : json({ status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)

  return fetchMock
}

/** Appels reçus par une route, dans l'ordre. */
export const callsTo = (fetchMock: ReturnType<typeof vi.fn>, key: string): URL[] =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][])
    .map(([input, init]: [string, RequestInit | undefined]): [URL, string] => [
      new URL(input, 'http://localhost'),
      init?.method ?? 'GET',
    ])
    .filter(([url, method]: [URL, string]): boolean => `${method} ${url.pathname}` === key)
    .map(([url]: [URL, string]): URL => url)
