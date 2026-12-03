/*
 * Connexion de co-édition d'une page : un document Yjs et un fournisseur Hocuspocus, un seul de chaque par page
 * ouverte. Chaque connexion présente un billet neuf, que la route délivre à usage unique. Ce module est chargé à la
 * demande, avec l'éditeur : l'application ne paie ni Yjs ni le fournisseur avant la première page.
 */

// -- Imports bibliothèques --
import { HocuspocusProvider, HocuspocusProviderWebsocket } from '@hocuspocus/provider'
import { COLLAB_PATH, COLLAB_RESTORED_SIGNAL } from '@jalon/shared'
import { Doc } from 'yjs'

// -- Imports internes --
import type {
  CollabConnection,
  CollabHandlers,
  CollabUser,
} from '@/components/ui/organisms/types/pageEditor.types'
import { codeOfTicketStatus } from '@/hooks/spaces/collab.utils'
import { avatarSchema } from '@/schemas/shared/avatar.schemas'
import { statusOf } from '@/services/api/error.utils'
import { fetchCollabTicket } from '@/services/spaces/collab.service'

/** Tentatives d'ouverture de la liaison avant d'abandonner (un refus d'upgrade ne se voit que comme une coupure). */
const CONNECT_ATTEMPTS_MAX: number = 6

const socketUrl = (): string =>
  `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}${COLLAB_PATH}`

/** Participants lus dans la présence : seuls les autres, une fois par compte, avec le nom, la couleur et l'avatar du serveur. */
export const usersOfAwareness = (
  states: ReadonlyMap<number, Record<string, unknown>>,
  ownClientId: number,
): CollabUser[] => {
  const seen: Map<string, CollabUser> = new Map()
  states.forEach((state: Record<string, unknown>, clientId: number): void => {
    const user: unknown = state['user']
    if (clientId === ownClientId || typeof user !== 'object' || user === null) {
      return
    }
    const { userId, name, color, avatar } = user as Record<string, unknown>
    if (typeof userId === 'string' && typeof name === 'string' && typeof color === 'string') {
      const parsed = avatarSchema.safeParse(avatar)
      seen.set(userId, { userId, name, color, ...(parsed.success ? { avatar: parsed.data } : {}) })
    }
  })

  return [...seen.values()]
}

/**
 * Ouvre la connexion d'une page ; en développement et dans le build des essais de navigateur (`--mode e2e`), une
 * connexion simulée remplace le réseau quand la page le demande. Le build de production n'en porte aucune trace.
 */
export const openCollab = async (
  pageId: string,
  handlers: CollabHandlers,
): Promise<CollabConnection> => {
  if (
    (import.meta.env.DEV || import.meta.env.MODE === 'e2e') &&
    (window as { __JALON_FAKE_COLLAB__?: unknown }).__JALON_FAKE_COLLAB__ !== undefined
  ) {
    const { openFakeCollab } =
      await import('@/components/ui/organisms/editor/page/collab/collab.fake')

    return openFakeCollab(handlers)
  }

  const ydoc: Doc = new Doc()
  let ticketStatus: number = 0
  // Le socket est à nous : ses tentatives sont bornées, et la fermeture d'un participant ne le rouvre pas seule.
  const socket: HocuspocusProviderWebsocket = new HocuspocusProviderWebsocket({
    url: socketUrl(),
    maxAttempts: CONNECT_ATTEMPTS_MAX,
    delay: 1_000,
    minDelay: 500,
    maxDelay: 15_000,
  })
  socket.on('maxAttemptsFailed', handlers.onGiveUp)
  const provider: HocuspocusProvider = new HocuspocusProvider({
    websocketProvider: socket,
    name: pageId,
    document: ydoc,
    token: async (): Promise<string> => {
      try {
        const answer = await fetchCollabTicket(pageId)
        ticketStatus = 0

        return answer.ticket
      } catch (error: unknown) {
        ticketStatus = statusOf(error) ?? 0
        throw error
      }
    },
    onAuthenticated: ({ scope }: { scope: string }): void =>
      handlers.onAuthenticated(scope === 'readonly'),
    onAuthenticationFailed: (): void => handlers.onClose(codeOfTicketStatus(ticketStatus)),
    onStatus: ({ status }: { status: string }): void => handlers.onLink(status === 'connected'),
    onClose: ({ event }: { event: { code: number } }): void => handlers.onClose(event.code),
    onStateless: ({ payload }: { payload: string }): void => {
      if (payload === COLLAB_RESTORED_SIGNAL) {
        handlers.onRestored()
      }
    },
  })
  // Sans cet appel un fournisseur qui partage un socket n'envoie rien et ne dit rien.
  provider.attach()

  const awareness = provider.awareness
  // La présence change aussi pendant le rendu de l'éditeur (son propre état à la création) : on la publie après.
  const publish = (): void => {
    if (awareness !== null) {
      const users: CollabUser[] = usersOfAwareness(awareness.getStates(), awareness.clientID)
      queueMicrotask((): void => handlers.onUsers(users))
    }
  }
  awareness?.on('change', publish)

  return {
    session: { ydoc, provider },
    reconnect: (): void => void socket.connect(),
    disconnect: (): void => socket.disconnect(),
    destroy: (): void => {
      awareness?.off('change', publish)
      provider.destroy()
      socket.destroy()
      ydoc.destroy()
    },
  }
}
