// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

/** Durée de vie d'une demande d'autorisation en attente de la décision de la personne. */
export const AUTHORIZATION_REQUEST_TTL_S = 10 * 60

/** Durée de vie d'un code d'autorisation. */
export const AUTHORIZATION_CODE_TTL_S = 60

/** Durée pendant laquelle un code déjà échangé reste reconnu : le rejouer révoque ce qu'il a délivré. */
export const USED_CODE_MEMORY_S = 10 * 60

/** Durée de vie d'un jeton d'accès. */
export const ACCESS_TOKEN_TTL_S = 60 * 60

/**
 * Délai pendant lequel le jeton de rafraîchissement qui vient d'être échangé, présenté de nouveau par le même client,
 * rend la même paire de jetons au lieu de révoquer la connexion : la réponse a pu se perdre en route.
 */
export const REFRESH_RETRY_WINDOW_S = 30

/**
 * Clients inscrits au plus ; au plafond, une inscription remplace le plus ancien client qui n'a jamais servi, et n'est
 * refusée que si tous ont déjà servi.
 */
export const MAX_CLIENTS = 500

/** Un client jamais servi disparaît après ce délai ; un client délaissé, après le second. */
export const UNUSED_CLIENT_TTL_MS = 60 * 60 * 1000
export const IDLE_CLIENT_TTL_MS = 90 * 24 * 60 * 60 * 1000

/** Connexions actives au plus par personne. */
export const MAX_CONNECTIONS_PER_PERSON = 50

/** Inscription : adresses de retour, longueur d'une adresse et du nom, taille du corps. */
export const MAX_REDIRECT_URIS = 5
export const MAX_REDIRECT_URI_LENGTH = 512
export const MAX_CLIENT_NAME_LENGTH = 100
export const MAX_REGISTRATION_BYTES = 8 * 1024

/** Projets et espaces au plus dans les limites d'une connexion. */
export const MAX_LIMIT_ENTRIES = 200

/**
 * Limites de débit des points d'entrée ouverts, par fenêtre ; une adresse IPv6 compte pour son /64. Au point d'entrée
 * des jetons, les échecs se comptent par adresse et les réussites par client.
 */
export const REGISTER_PER_ADDRESS = 10
export const REGISTER_WINDOW_MS = 60 * 60 * 1000
export const AUTHORIZE_PER_ADDRESS = 30
export const TOKEN_PER_ADDRESS = 60
export const TOKEN_FAILURES_PER_ADDRESS = 20
export const TOKEN_PER_CLIENT = 60
export const REVOKE_PER_ADDRESS = 30
export const OAUTH_WINDOW_MS = 60 * 1000

/** Portées que le serveur d'autorisation connaît ; toute autre valeur demandée est ignorée. */
export const SCOPE_READ = 'mcp:read'
export const SCOPE_WRITE = 'mcp:write'
export const SCOPES_SUPPORTED: readonly string[] = [SCOPE_READ, SCOPE_WRITE]

/** Préfixes des jetons d'une connexion, distincts de celui des jetons de compte de service (`jln_`). */
export const ACCESS_TOKEN_PREFIX = 'jlp_'
export const REFRESH_TOKEN_PREFIX = 'jlr_'

/** Chemin de l'écran de consentement de l'application. */
export const CONSENT_PATH = '/assistant/autoriser'

/**
 * Clés qu'une connexion peut porter : celles qu'appellent les outils MCP, rien d'autre. Aucune clé d'instance, de
 * suppression, de membres, de restriction, de workflow ni de réglage ; déplacer une page vers un autre espace, qui
 * demande la suppression dans l'espace d'origine, reste donc refusé.
 */
export const CONNECTION_WRITE_KEYS: readonly PermissionKey[] = [
  'project.read',
  'page.read',
  'issue.create',
  'issue.edit.own',
  'issue.edit.any',
  'issue.assign',
  'issue.transition',
  'issue.comment',
  'issue.time.log',
  'page.create',
  'page.edit',
  'page.comment',
]

/** Clés d'une connexion en lecture seule. */
export const CONNECTION_READ_KEYS: readonly PermissionKey[] = ['project.read', 'page.read']
