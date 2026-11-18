// -- Imports internes --
import { reasonOf, statusOf } from '@/services/api/error.utils'

/** Motifs nommés des refus des intégrations : 400 de validation et 409 d'état. */
export const INTEGRATION_REASONS = [
  'host_invalid',
  'host_private_network',
  'destination_exists',
  'url_invalid',
  'url_https_required',
  'url_private_network',
  'host_not_allowed',
  'webhook_limit',
  'webhook_disabled',
  'delivery_not_dead',
  'tokens_active',
  'inactive_user',
  'already_granted',
  'space_archived',
] as const

export type IntegrationReason = (typeof INTEGRATION_REASONS)[number]

/** Clé du texte d'un refus : motif nommé, sinon droits retirés, élément disparu, conflit sans motif ou échec. */
export type IntegrationErrorKey =
  IntegrationReason | 'forbidden' | 'notFound' | 'conflict' | 'invalid' | 'generic'

/**
 * Clé du texte d'un refus. Le texte vient toujours de l'interface : ni le message du serveur ni son corps ne
 * sont repris, pour qu'aucune saisie ne revienne à l'écran.
 */
export const integrationErrorKey = (error: Error): IntegrationErrorKey => {
  const reason: string | undefined = reasonOf(error)
  const named: IntegrationReason | undefined = INTEGRATION_REASONS.find(
    (known: IntegrationReason): boolean => known === reason,
  )
  if (named !== undefined) {
    return named
  }
  const status: number | undefined = statusOf(error)

  return status === 403
    ? 'forbidden'
    : status === 404
      ? 'notFound'
      : status === 409
        ? 'conflict'
        : status === 400
          ? 'invalid'
          : 'generic'
}
