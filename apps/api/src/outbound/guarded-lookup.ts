// -- Imports bibliothèques --
import { lookup as dnsLookup } from 'node:dns'
import type { LookupFunction } from 'node:net'

// -- Imports internes --
import { AddressRefusal, isInternalAddress } from './address-policy.js'
import type { AddressPolicy } from './address-policy.js'

/**
 * Résolution de noms qui applique la politique d'adresse à ce que la socket va réellement joindre : Node se connecte à
 * l'adresse rendue ici, donc un nom qui se résout autrement qu'à la configuration (DNS rebinding) est refusé au moment
 * de la connexion. La résolution est injectable pour les tests.
 */
export const guardedLookup =
  (policy: AddressPolicy, resolve: LookupFunction = dnsLookup as LookupFunction): LookupFunction =>
  (hostname, options, callback) => {
    resolve(hostname, options, (error, address, family) => {
      if (error !== null) {
        callback(error, address, family)

        return
      }
      const addresses =
        typeof address === 'string' ? [address] : address.map((item) => item.address)
      if (!policy.allowPrivateNetworks && addresses.some((item) => isInternalAddress(item))) {
        callback(new AddressRefusal('private_network') as unknown as NodeJS.ErrnoException, '', 4)

        return
      }
      callback(null, address, family)
    })
  }
