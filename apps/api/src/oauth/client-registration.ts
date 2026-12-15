// -- Imports bibliothèques --
import { containsNul } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { acceptableClientName } from './client-name.js'
import type { OAuthErrorCode } from './oauth-errors.js'
import { MAX_REDIRECT_URIS, MAX_REGISTRATION_BYTES } from './oauth.constants.js'
import { canonicalRedirectUri, isRedirectAllowed } from './redirect-uri.js'
import type { RedirectPolicy } from './redirect-uri.js'

const GRANT_TYPES = ['authorization_code', 'refresh_token'] as const

const word = z.string().max(100)

/**
 * Ce que l'inscription lit ; tout autre champ est ignoré (RFC 7591, section 2). Tout client est inscrit comme client
 * public : la méthode d'authentification qu'il demande est lue sans être retenue, et la réponse annonce `none`, ce
 * que la RFC permet au serveur. Des assistants courants demandent une méthode à secret puis suivent la réponse. Les
 * types de demande et de réponse inconnus sont ignorés de même : seuls le code d'autorisation et le rafraîchissement
 * existent ici.
 */
const registrationSchema = z.looseObject({
  redirect_uris: z.array(z.unknown()).min(1).max(MAX_REDIRECT_URIS),
  client_name: z.string().max(1000).optional(),
  token_endpoint_auth_method: word.optional(),
  grant_types: z.array(word).min(1).max(10).optional(),
  response_types: z.array(word).min(1).max(10).optional(),
})

/** L'inscription jugée : les valeurs retenues, ou le code d'erreur de la RFC 7591. */
export type RegistrationOutcome =
  | {
      ok: true
      name: string | null
      redirectUris: string[]
      refreshAllowed: boolean
    }
  | { ok: false; error: OAuthErrorCode; description: string }

const refused = (error: OAuthErrorCode, description: string): RegistrationOutcome => ({
  ok: false,
  error,
  description,
})

/**
 * Juge une demande d'inscription : client public, adresses de retour sur la boucle locale ou en `https` sur un hôte
 * permis, gardées sous leur forme canonique, nom borné aux caractères permis. Sans `grant_types`, le client n'a que le
 * code d'autorisation (RFC 7591) et ne reçoit donc pas de jeton de rafraîchissement.
 */
export const judgeRegistration = (body: unknown, policy: RedirectPolicy): RegistrationOutcome => {
  if (JSON.stringify(body ?? null).length > MAX_REGISTRATION_BYTES) {
    return refused('invalid_client_metadata', 'The registration request is too large.')
  }
  if (containsNul(body)) {
    return refused('invalid_client_metadata', 'The registration request contains a null character.')
  }
  const parsed = registrationSchema.safeParse(body)
  if (!parsed.success) {
    const onRedirects = parsed.error.issues.some((issue) => issue.path[0] === 'redirect_uris')

    return onRedirects
      ? refused('invalid_redirect_uri', 'Between 1 and 5 redirect URIs are required.')
      : refused(
          'invalid_client_metadata',
          'Only public clients using the authorization code with PKCE are accepted.',
        )
  }
  const uris = parsed.data.redirect_uris.map(canonicalRedirectUri)
  if (!uris.every((uri): uri is string => uri !== null && isRedirectAllowed(uri, policy))) {
    return refused(
      'invalid_redirect_uri',
      'Redirect URIs must use http on a loopback address, or https on a host this server allows, without a fragment.',
    )
  }
  const rawName = parsed.data.client_name
  const name = rawName === undefined ? null : acceptableClientName(rawName)
  if (rawName !== undefined && name === null) {
    return refused(
      'invalid_client_metadata',
      'The client name must be 1 to 100 letters, digits, spaces or common punctuation.',
    )
  }
  const grants = (parsed.data.grant_types ?? ['authorization_code']).filter((grant) =>
    (GRANT_TYPES as readonly string[]).includes(grant),
  )
  if (!grants.includes('authorization_code')) {
    return refused('invalid_client_metadata', 'The authorization_code grant type is required.')
  }
  if (parsed.data.response_types !== undefined && !parsed.data.response_types.includes('code')) {
    return refused('invalid_client_metadata', 'The code response type is required.')
  }

  return {
    ok: true,
    name,
    redirectUris: [...new Set(uris)],
    refreshAllowed: grants.includes('refresh_token'),
  }
}

const SAFE_WORD = /^[A-Za-z0-9_.:-]{1,60}$/

const safeWords = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value])
    .filter((item): item is string => typeof item === 'string' && SAFE_WORD.test(item))
    .slice(0, 10)

/**
 * Ce qu'une demande d'inscription refusée laisse au journal pour le diagnostic : des mots de vocabulaire et des noms
 * d'hôte, bornés et filtrés, jamais le nom déclaré ni une adresse entière.
 */
export const registrationShape = (body: unknown): Record<string, unknown> => {
  const fields = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {}
  const redirects = Array.isArray(fields['redirect_uris']) ? fields['redirect_uris'] : []

  return {
    authMethod: safeWords(fields['token_endpoint_auth_method'])[0] ?? null,
    grantTypes: safeWords(fields['grant_types']),
    responseTypes: safeWords(fields['response_types']),
    redirectHosts: redirects
      .slice(0, MAX_REDIRECT_URIS)
      .map((uri) => {
        try {
          const url = new URL(String(uri))

          return `${url.protocol}//${url.host}`.slice(0, 120)
        } catch {
          return 'invalide'
        }
      })
      .filter((host) => /^[a-z]+:\/\/[A-Za-z0-9.:[\]-]*$/.test(host) || host === 'invalide'),
  }
}
