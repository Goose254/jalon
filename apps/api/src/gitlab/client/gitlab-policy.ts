// -- Imports internes --
import type { AddressPolicy } from './address-policy.js'
import type { Env } from '../../config/env.js'
import { outboundPolicyOf } from '../../outbound/outbound-policy.js'

/** Règles d'adresse de GitLab : celles de tous les appels sortants. */
export const policyOf = (
  config: Pick<
    Env,
    'NODE_ENV' | 'OUTBOUND_ALLOW_PRIVATE_NETWORKS' | 'GITLAB_ALLOW_PRIVATE_NETWORKS'
  >,
): AddressPolicy => outboundPolicyOf(config)
