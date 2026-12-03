// -- Imports bibliothèques --
import { createHash } from 'node:crypto'

// -- Imports internes --
import type { OutboxMeta } from '../outbox/outbox.types.js'

/**
 * L'identifiant de la livraison d'une ligne de l'outbox à un webhook : le même à chaque remise de la ligne, donc une
 * remise répétée ne range pas de seconde livraison. Les 48 premiers bits sont l'ordre de la ligne : à instant égal,
 * deux livraisons d'un webhook partent dans l'ordre des changements. Le reste est un condensat de la ligne et du webhook.
 */
export const deliveryIdFor = (meta: OutboxMeta, webhookId: string): string => {
  const hash = createHash('sha256').update(`${meta.id}:${webhookId}`).digest('hex')
  const order = (meta.seq % 2 ** 48).toString(16).padStart(12, '0')

  return `${order.slice(0, 8)}-${order.slice(8)}-8${hash.slice(0, 3)}-a${hash.slice(3, 6)}-${hash.slice(6, 18)}`
}
