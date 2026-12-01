/*
 * Transport des requêtes sortantes qui lisent la réponse (GitLab) : même résolution gardée que les envois de webhooks,
 * donc l'adresse jugée est celle à laquelle la socket se connecte, sans seconde résolution. Une connexion par appel.
 */

// -- Imports bibliothèques --
import { request as httpRequest } from 'node:http'
import type { IncomingMessage } from 'node:http'
import { request as httpsRequest } from 'node:https'
import type { LookupFunction } from 'node:net'
import { Readable } from 'node:stream'

// -- Imports internes --
import { AddressRefusal, isInternalAddress, isLocalOnlyHost } from './address-policy.js'
import type { AddressPolicy } from './address-policy.js'
import { guardedLookup } from './guarded-lookup.js'

/** Statuts dont la réponse n'a pas de corps : `Response` refuse d'en recevoir un. */
const WITHOUT_BODY = new Set([101, 204, 205, 304])

const toResponse = (res: IncomingMessage): Response => {
  const headers = new Headers()
  for (const [name, value] of Object.entries(res.headers)) {
    for (const item of [value ?? []].flat()) {
      headers.append(name, item)
    }
  }
  const status = res.statusCode ?? 0
  if (WITHOUT_BODY.has(status)) {
    res.resume()

    return new Response(null, { status, headers })
  }

  return new Response(Readable.toWeb(res) as ReadableStream<Uint8Array>, { status, headers })
}

/**
 * Un `fetch` restreint à ce que ces appels emploient : méthode, en-têtes, corps texte ou formulaire, signal d'annulation. Un refus de
 * la politique rejette avec un `AddressRefusal`.
 */
export const guardedFetch =
  (policy: AddressPolicy, lookup?: LookupFunction): typeof fetch =>
  (input, init) =>
    new Promise<Response>((resolve, reject) => {
      const url =
        input instanceof URL ? input : new URL(input instanceof Request ? input.url : input)
      // Node ne résout pas une adresse IP littérale : la politique la juge ici, comme la résolution gardée juge un nom.
      if (
        !policy.allowPrivateNetworks &&
        (isLocalOnlyHost(url.hostname) || isInternalAddress(url.hostname))
      ) {
        reject(new AddressRefusal('private_network'))

        return
      }
      const send = url.protocol === 'https:' ? httpsRequest : httpRequest
      const req = send(url, {
        method: init?.method ?? 'GET',
        // Les en-têtes arrivent en objet simple ou en `Headers` selon l'appelant : Node n'envoie rien d'un `Headers`
        // passé tel quel, donc on les ramène toujours à un objet simple.
        headers: Object.fromEntries(new Headers(init?.headers ?? undefined)),
        agent: false,
        lookup: guardedLookup(policy, lookup),
      })
      const abort = (): void => {
        req.destroy(init?.signal?.reason as Error | undefined)
      }
      init?.signal?.addEventListener('abort', abort, { once: true })
      if (init?.signal?.aborted === true) {
        abort()
      }
      req.on('error', reject)
      req.on('response', (res) => resolve(toResponse(res)))
      const body = init?.body
      req.end(
        typeof body === 'string'
          ? body
          : body instanceof URLSearchParams
            ? body.toString()
            : undefined,
      )
    })
