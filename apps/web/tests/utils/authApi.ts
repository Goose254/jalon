import { vi } from 'vitest'

/** Réponse simulée d'une route : le statut et le corps JSON (aucun corps sur un 204). */
export type FakeReply = { status?: number; body?: unknown }

/** Une réponse fixe, ou une fonction appelée à chaque requête (pour les routes qui changent d'état). */
export type FakeRoute = FakeReply | (() => FakeReply)

/** Corps de la dernière requête reçue par une route, décodé. */
export type SentBodies = Record<string, unknown[]>

/** État de l'instance de tous les essais, sauf un essai qui le simule autrement : installée. */
const INSTANCE_ROUTE: FakeRoute = {
  body: { configured: true, name: 'Jalon', timezone: 'Europe/Paris', dateFormat: 'long' },
}

/**
 * Remplace fetch par une table de routes `MÉTHODE /api/chemin`. Une route absente répond 404. Renvoie le
 * mock et, par route, les corps JSON reçus, pour vérifier ce que l'interface envoie.
 */
export const mockAuthApi = (
  routes: Record<string, FakeRoute>,
): { fetchMock: ReturnType<typeof vi.fn>; sent: SentBodies } => {
  const sent: SentBodies = {}
  const fetchMock = vi.fn(async (url: string, init?: RequestInit): Promise<Response> => {
    const key: string = `${init?.method ?? 'GET'} ${url}`
    if (typeof init?.body === 'string') {
      ;(sent[key] ??= []).push(JSON.parse(init.body))
    }
    const route: FakeRoute | undefined =
      routes[key] ?? (key === 'GET /api/instance' ? INSTANCE_ROUTE : undefined)
    const reply: FakeReply = typeof route === 'function' ? route() : (route ?? { status: 404 })
    const status: number = reply.status ?? 200
    if (status === 204 || reply.body === undefined) {
      return new Response(status === 204 ? null : '{}', {
        status,
        headers: { 'content-type': 'application/json' },
      })
    }

    return new Response(JSON.stringify(reply.body), {
      status,
      headers: { 'content-type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)

  return { fetchMock, sent }
}

/** Session de l'ouverture : 401 avant la connexion, la personne ensuite (la route répond selon `open`). */
export const sessionRoute =
  (
    state: { open: boolean },
    me: {
      id: string
      email: string
      displayName: string
      isInstanceAdmin: boolean
      instancePermissions: string[]
    },
  ): FakeRoute =>
  (): FakeReply =>
    state.open ? { status: 200, body: me } : { status: 401, body: {} }

/** Utilisateur neutre des tests de connexion. */
export const FAKE_ME = {
  id: 'u1',
  email: 'camille.laurent@example.com',
  displayName: 'Camille Laurent',
  isInstanceAdmin: false,
  instancePermissions: [] as string[],
}

/** Dix codes de secours factices. */
export const FAKE_RECOVERY_CODES: string[] = [
  'aaaaa-11111',
  'bbbbb-22222',
  'ccccc-33333',
  'ddddd-44444',
  'eeeee-55555',
  'fffff-66666',
  'ggggg-77777',
  'hhhhh-88888',
  'iiiii-99999',
  'jjjjj-00000',
]
