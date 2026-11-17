// -- Imports internes --
import type { ValkeyService } from './valkey.service.js'

/** Canal où paraît tout événement qui peut retirer un droit ouvert : droits, restrictions, statut, session. */
export const REVOCATION_CHANNEL = 'jalon:revocation'

/** Valeur du message quand tous les comptes sont concernés ; sinon le message est l'identifiant du compte. */
export const REVOCATION_ALL = '*'

/**
 * Annonce qu'un droit a pu changer : les connexions ouvertes du compte (ou de tous) sont réévaluées. Au mieux : une
 * annonce perdue est rattrapée par la réévaluation périodique, elle ne fait jamais échouer l'écriture qui l'émet.
 */
export const announceRevocation = async (
  valkey: ValkeyService,
  scope: string = REVOCATION_ALL,
): Promise<void> => {
  try {
    await valkey.client.publish(REVOCATION_CHANNEL, scope)
  } catch {
    // Valkey indisponible : la réévaluation périodique prend le relais.
  }
}
