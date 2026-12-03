// -- Imports internes --
import type { RequestOrigin } from './request-context.js'
import type { AuditEntry } from '../audit/audit.types.js'
import type { OidcFailureReason } from '../oidc/oidc.types.js'

/**
 * Issue d'un retour du fournisseur, traduite en chemin de l'application par le contrôleur. Les issues de la
 * connexion mènent à la page de connexion, celles du rattachement (`link_*`, `linked`) et de la nouvelle authentification (`reauth*`) à la page du compte :
 * chacune est une classe fermée, jamais un texte reflété.
 */
export type OidcOutcome =
  | 'success'
  | 'request'
  | 'refused'
  | 'unavailable'
  | 'unverified'
  | 'request_refused'
  | 'deactivated'
  | 'linked'
  | 'link_taken'
  | 'link_unavailable'
  | 'link_unverified'
  | 'link_refused'
  | 'reauthenticated'
  | 'reauth_unavailable'
  | 'reauth_unverified'
  | 'reauth_refused'

/** Motifs où le fournisseur n'a pas répondu comme il faut : réessayer, puis prévenir un administrateur. */
const PROVIDER_FAULT: ReadonlySet<OidcFailureReason> = new Set([
  'provider_unavailable',
  'token_error',
  'id_token_invalid',
  'internal_error',
])

/** Issue d'une connexion refusée : la classe que la page de connexion sait expliquer sans rien révéler de plus. */
export const signInOutcome = (reason: OidcFailureReason): OidcOutcome => {
  if (PROVIDER_FAULT.has(reason)) {
    return 'unavailable'
  }
  switch (reason) {
    case 'email_unverified':
    case 'email_missing':
      return 'unverified'
    case 'access_request_refused':
      return 'request_refused'
    case 'account_deactivated':
      return 'deactivated'
    default:
      return 'refused'
  }
}

/** Issue d'un rattachement refusé. */
export const linkOutcome = (reason: OidcFailureReason): OidcOutcome => {
  if (PROVIDER_FAULT.has(reason)) {
    return 'link_unavailable'
  }
  switch (reason) {
    case 'email_unverified':
    case 'email_missing':
      return 'link_unverified'
    case 'identity_taken':
      return 'link_taken'
    default:
      return 'link_refused'
  }
}

/** Issue d'une nouvelle authentification refusée. */
export const reauthOutcome = (reason: OidcFailureReason): OidcOutcome => {
  if (PROVIDER_FAULT.has(reason)) {
    return 'reauth_unavailable'
  }

  return reason === 'email_unverified' || reason === 'email_missing'
    ? 'reauth_unverified'
    : 'reauth_refused'
}

/** Événement d'audit d'un refus : le motif, et le code d'erreur OAuth du fournisseur quand il en a donné un. */
export const failureEntry = (
  reason: OidcFailureReason,
  origin: RequestOrigin,
  userId?: string,
  providerError?: string,
): AuditEntry => ({
  actorId: userId ?? null,
  action: 'auth.oidc.failure',
  targetType: userId === undefined ? undefined : 'user',
  targetId: userId,
  data: providerError === undefined ? { reason } : { reason, providerError },
  ip: origin.ip,
})
