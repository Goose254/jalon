/*
 * Un POST sortant avec les garanties communes des appels vers l'extérieur : adresse contrôlée avant l'envoi et sur
 * l'adresse réellement jointe, aucune redirection suivie, délai maximal sur l'ensemble de l'échange, réponse lue
 * jusqu'à un plafond puis jetée (seuls le statut, l'en-tête `Retry-After` et la durée sont gardés).
 */

// -- Imports bibliothèques --
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import type { LookupFunction } from 'node:net'

// -- Imports internes --
import { AddressRefusal, checkAddress } from './address-policy.js'
import type { AddressPolicy } from './address-policy.js'
import { guardedLookup } from './guarded-lookup.js'

/**
 * Échec avant toute réponse : adresse refusée par la politique, délai dépassé, certificat du serveur refusé (`tls`),
 * ou réseau (connexion, coupure).
 */
export class OutboundError extends Error {
  constructor(readonly code: 'address_refused' | 'timeout' | 'tls' | 'network') {
    super(code)
    this.name = 'OutboundError'
  }
}

export type OutboundRequest = {
  url: string
  headers: Record<string, string>
  body: string
  policy: AddressPolicy
  timeoutMs: number
  /** Plafond des octets de réponse lus ; le reste est jeté. */
  maxResponseBytes?: number
  /** Résolution de noms, remplacée par les tests. */
  lookup?: LookupFunction
}

export type OutboundResponse = {
  status: number
  /** Valeur brute de `Retry-After`, ou `null`. */
  retryAfter: string | null
  durationMs: number
}

const DEFAULT_MAX_RESPONSE_BYTES = 16 * 1024

/** Codes des erreurs de vérification du certificat : chaîne non reconnue, certificat échu, nom qui ne correspond pas. */
const CERTIFICATE_ERRORS: ReadonlySet<string> = new Set([
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'CERT_HAS_EXPIRED',
  'CERT_NOT_YET_VALID',
  'CERT_UNTRUSTED',
  'CERT_REVOKED',
  'ERR_TLS_CERT_ALTNAME_INVALID',
])

const failureOf = (error: Error): OutboundError => {
  if (error instanceof AddressRefusal) {
    return new OutboundError('address_refused')
  }
  const code = (error as NodeJS.ErrnoException).code

  return new OutboundError(code !== undefined && CERTIFICATE_ERRORS.has(code) ? 'tls' : 'network')
}

export const sendOutbound = (input: OutboundRequest): Promise<OutboundResponse> => {
  let url: URL
  try {
    url = checkAddress(input.url, input.policy, { allowQuery: true })
  } catch (error) {
    return Promise.reject(
      error instanceof AddressRefusal ? new OutboundError('address_refused') : error,
    )
  }
  const started = Date.now()
  const maxBytes = input.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES

  return new Promise<OutboundResponse>((resolve, reject) => {
    let settled = false
    let timer: NodeJS.Timeout | null = null
    const finish = (outcome: () => void): void => {
      if (!settled) {
        settled = true
        if (timer !== null) {
          clearTimeout(timer)
        }
        outcome()
      }
    }
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest
    const req = send(url, {
      method: 'POST',
      headers: { ...input.headers, 'Content-Length': Buffer.byteLength(input.body) },
      // Une connexion par appel, jamais reprise : la politique s'applique à chaque connexion, et rien ne reste ouvert.
      agent: false,
      lookup: guardedLookup(input.policy, input.lookup),
    })
    timer = setTimeout(() => {
      finish(() => reject(new OutboundError('timeout')))
      req.destroy()
    }, input.timeoutMs)
    req.on('error', (error) => {
      finish(() => reject(failureOf(error)))
    })
    req.on('response', (res) => {
      let read = 0
      const done = (): void =>
        finish(() =>
          resolve({
            status: res.statusCode ?? 0,
            retryAfter: [res.headers['retry-after']].flat()[0] ?? null,
            durationMs: Date.now() - started,
          }),
        )
      res.on('data', (chunk: Buffer) => {
        read += chunk.length
        if (read > maxBytes) {
          res.destroy()
          done()
        }
      })
      res.on('end', done)
      res.on('error', () => finish(() => reject(new OutboundError('network'))))
      res.on('close', () => {
        if (!res.complete) {
          done()
        }
      })
    })
    req.end(input.body)
  })
}
