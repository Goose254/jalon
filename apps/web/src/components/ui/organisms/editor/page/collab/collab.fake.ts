/*
 * Connexion simulée pour les essais de l'interface : aucun réseau, un document local et une présence qui se
 * pilote depuis la page par `window.__jalonCollab`. Elle n'est chargée qu'en développement et dans le build des essais
 * de navigateur, sur demande de la page.
 */

// -- Imports bibliothèques --
import { Awareness } from 'y-protocols/awareness'
import { Doc } from 'yjs'

// -- Imports internes --
import type {
  CollabConnection,
  CollabHandlers,
  CollabUser,
} from '@/components/ui/organisms/types/pageEditor.types'

/** Réglage posé par la page avant le chargement : `readOnly` donne la portée de la connexion. */
type FakeSetup = { readOnly?: boolean }

/** Commandes que la page appelle pour jouer ce que le serveur ferait. */
type FakeControls = {
  close: (code: number) => void
  link: (open: boolean) => void
  authenticate: (readOnly: boolean) => void
  giveUp: () => void
  users: (users: CollabUser[]) => void
  restored: () => void
  readonly connections: number
}

// Le compte vit au niveau du module : un montage rejoué ouvre deux connexions simulées, et la page ne doit pas
// dépendre de celle dont elle tient les commandes.
let opened: number = 0

/** Ouvre la connexion simulée et expose ses commandes. */
export const openFakeCollab = (handlers: CollabHandlers): CollabConnection => {
  const ydoc: Doc = new Doc()
  const awareness: Awareness = new Awareness(ydoc)
  const target = window as unknown as {
    __JALON_FAKE_COLLAB__?: FakeSetup
    __jalonCollab?: FakeControls
  }
  const readOnly: boolean = target.__JALON_FAKE_COLLAB__?.readOnly === true
  const controls: FakeControls = {
    close: handlers.onClose,
    link: handlers.onLink,
    authenticate: handlers.onAuthenticated,
    giveUp: handlers.onGiveUp,
    users: handlers.onUsers,
    restored: handlers.onRestored,
    get connections(): number {
      return opened
    },
  }
  opened += 1
  target.__jalonCollab = controls
  queueMicrotask((): void => {
    handlers.onLink(true)
    handlers.onAuthenticated(readOnly)
  })

  return {
    session: { ydoc, provider: { awareness } },
    reconnect: (): void => {
      opened += 1
      handlers.onLink(true)
      handlers.onAuthenticated(readOnly)
    },
    disconnect: (): void => handlers.onLink(false),
    destroy: (): void => {
      awareness.destroy()
      ydoc.destroy()
    },
  }
}
