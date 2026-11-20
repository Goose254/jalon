// -- Imports bibliothèques --
import type { MailTestResult } from '@jalon/shared'

// -- Imports internes --
import { AddressRefusal } from '../outbound/address-policy.js'

const UNREACHABLE = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ECONNECTION',
  'EDNS',
  'ESOCKET',
])

const TLS_FAILURES = new Set([
  'ETLS',
  'EREQUIRETLS',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'CERT_HAS_EXPIRED',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'ERR_TLS_CERT_ALTNAME_INVALID',
])

/**
 * Ramène un échec d'envoi à une classe : jamais le texte de l'erreur, qui peut citer la réponse du serveur. L'appelant
 * ne voit donc ni bannière ni message d'un serveur qu'il a désigné.
 */
export const classifyMailFailure = (error: unknown): MailTestResult => {
  if (error instanceof AddressRefusal) {
    return 'address_refused'
  }
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''
  const status =
    typeof error === 'object' && error !== null && 'responseCode' in error
      ? Number(error.responseCode)
      : 0
  if (code === 'ETIMEDOUT' || code === 'ECONNTIMEOUT' || code === 'ESOCKETTIMEDOUT') {
    return 'timeout'
  }
  if (TLS_FAILURES.has(code) || code.startsWith('ERR_SSL')) {
    return 'tls_failed'
  }
  if (code === 'EAUTH') {
    return 'auth_failed'
  }
  if (code === 'EENVELOPE' || (status >= 500 && status < 600)) {
    return 'rejected'
  }

  return UNREACHABLE.has(code) ? 'unreachable' : 'failed'
}
