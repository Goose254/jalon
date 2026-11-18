/** Codes d'erreur que le serveur donne aux événements abandonnés. */
const KNOWN_CODES = [
  'shape',
  'gitlab_unreachable',
  'gitlab_server_error',
  'gitlab_rate_limited',
  'gitlab_unauthorized',
  'gitlab_forbidden',
  'internal',
] as const

/** Genres d'événements reçus de GitLab. */
const KNOWN_KINDS = ['push', 'tag', 'merge_request', 'pipeline', 'release'] as const

/** Code d'erreur connu, ou `unknown` pour un code que cette version de l'interface ne traduit pas. */
export const errorCodeOf = (error: string | null): (typeof KNOWN_CODES)[number] | 'unknown' =>
  KNOWN_CODES.find((known: string): boolean => known === error) ?? 'unknown'

/** Genre d'événement connu, ou `unknown`. */
export const kindOf = (kind: string): (typeof KNOWN_KINDS)[number] | 'unknown' =>
  KNOWN_KINDS.find((known: string): boolean => known === kind) ?? 'unknown'
