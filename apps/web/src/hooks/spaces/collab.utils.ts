// -- Imports bibliothèques --
import { COLLAB_CLOSE } from '@jalon/shared'

// -- Imports internes --
import type { CollabStopReason } from '@/components/ui/organisms/types/pageEditor.types'

/** Échecs consécutifs, sans connexion établie entre eux, après lesquels la reconnexion s'arrête. */
export const COLLAB_FAILURES_MAX: number = 6

/** Délai de base d'une nouvelle tentative pilotée par l'application, en millisecondes. */
const RETRY_BASE_MS: number = 2_000

/** Délai maximal entre deux tentatives, en millisecondes. */
const RETRY_MAX_MS: number = 30_000

/** Code que l'application se donne quand la connexion échoue sans avoir de code du serveur (billet refusé). */
export const COLLAB_NO_CODE: number = 0

/** Code de fermeture pour un document ou une mise à jour trop gros côté protocole WebSocket. */
const CLOSE_MESSAGE_TOO_BIG: number = 1009

/** Ce que l'application fait d'une fermeture de la connexion */
export type CloseDecision =
  | { kind: 'stop'; reason: CollabStopReason }
  | { kind: 'readOnly' }
  | { kind: 'backoff' }
  | { kind: 'auto' }

/**
 * Décision pour un code de fermeture : les codes d'arrêt ne se reconnectent pas, la perte du droit d'écriture se
 * reconnecte en lecture, un serveur plein se réessaie plus tard avec un délai croissant, le reste laisse le
 * fournisseur se reconnecter. Au-delà de `COLLAB_FAILURES_MAX` échecs de suite, la connexion s'arrête.
 */
export const decideClose = (code: number, failures: number): CloseDecision => {
  if (code === COLLAB_CLOSE.unauthenticated) {
    return { kind: 'stop', reason: 'signin' }
  }
  if (code === COLLAB_CLOSE.forbidden) {
    return { kind: 'stop', reason: 'forbidden' }
  }
  if (code === COLLAB_CLOSE.tooLarge || code === CLOSE_MESSAGE_TOO_BIG) {
    return { kind: 'stop', reason: 'tooLarge' }
  }
  if (code === COLLAB_CLOSE.readOnlyRequired) {
    return { kind: 'readOnly' }
  }
  if (failures >= COLLAB_FAILURES_MAX) {
    return { kind: 'stop', reason: 'unavailable' }
  }

  return code === COLLAB_CLOSE.busy || code === COLLAB_NO_CODE
    ? { kind: 'backoff' }
    : { kind: 'auto' }
}

/** Délai avant la nouvelle tentative numéro `failures` : double à chaque échec, borné. */
export const retryDelay = (failures: number): number =>
  Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** Math.max(0, failures - 1))

/** Code de fermeture que l'application déduit d'un refus de la route du billet. */
export const codeOfTicketStatus = (status: number): number => {
  if (status === 401) {
    return COLLAB_CLOSE.unauthenticated
  }

  return status === 403 || status === 404 ? COLLAB_CLOSE.forbidden : COLLAB_NO_CODE
}
