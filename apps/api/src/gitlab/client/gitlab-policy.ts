// -- Imports internes --
import type { AddressPolicy } from './address-policy.js'
import type { Env } from '../../config/env.js'

/** Règles d'adresse tirées de l'environnement : HTTPS en production, réseaux privés selon la variable ou l'environnement. */
export const policyOf = (
  config: Pick<Env, 'NODE_ENV' | 'GITLAB_ALLOW_PRIVATE_NETWORKS'>,
): AddressPolicy => ({
  requireHttps: config.NODE_ENV === 'production',
  allowPrivateNetworks: config.GITLAB_ALLOW_PRIVATE_NETWORKS ?? config.NODE_ENV !== 'production',
})
