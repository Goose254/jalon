/*
 * Petites pièces de la relève : le délai d'un message et les lignes de journal des refus.
 */

// -- Imports bibliothèques --
import type { InboundRefusal } from '@jalon/shared'

// -- Imports internes --
import type { Refusal } from './inbound-gate.service.js'
import type { InboundLogWrite } from './inbound-mail.repo.js'
import type { InboundMessage } from './parsed-message.js'

export class MessageTimeout extends Error {}

export const withTimeout = async <T>(work: Promise<T>, ms: number): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new MessageTimeout()), ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/** Ligne de journal d'un message écarté avant toute vérification : le domaine de l'expéditeur seul. */
export const refusalEntry = (
  reason: InboundRefusal | null,
  message: InboundMessage | null,
  outcome: 'refused' | 'failed' = 'refused',
): InboundLogWrite => {
  const from = message?.from.length === 1 ? message.from[0] : undefined
  const at = from?.lastIndexOf('@') ?? -1

  return {
    sender: null,
    senderDomain: from === undefined || at === -1 ? null : from.slice(at + 1).toLowerCase(),
    kind: null,
    projectId: null,
    issue: null,
    outcome,
    reason,
  }
}

/** Refus d'un message d'un compte connu, après la porte. */
export const refusalEntryOf = (
  reason: InboundRefusal,
  account: Refusal['account'],
  kind: Refusal['kind'],
): Refusal => ({
  reason,
  senderDomain: null,
  account,
  explain: true,
  kind,
  projectId: null,
  logged: true,
})
