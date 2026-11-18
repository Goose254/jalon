// -- Imports internes --
import type { AddressPolicy } from './address-policy.js'
import type { Env } from '../config/env.js'

/**
 * Règles d'adresse des appels sortants tirées de l'environnement : HTTPS en production, réseaux privés selon
 * `OUTBOUND_ALLOW_PRIVATE_NETWORKS`, à défaut son ancien nom `GITLAB_ALLOW_PRIVATE_NETWORKS`, à défaut l'environnement.
 */
export const outboundPolicyOf = (
  config: Pick<
    Env,
    'NODE_ENV' | 'OUTBOUND_ALLOW_PRIVATE_NETWORKS' | 'GITLAB_ALLOW_PRIVATE_NETWORKS'
  >,
): AddressPolicy => ({
  requireHttps: config.NODE_ENV === 'production',
  allowPrivateNetworks:
    config.OUTBOUND_ALLOW_PRIVATE_NETWORKS ??
    config.GITLAB_ALLOW_PRIVATE_NETWORKS ??
    config.NODE_ENV !== 'production',
})
