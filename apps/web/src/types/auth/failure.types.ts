/** Nature d'un échec de l'API, ramenée à ce que l'interface distingue */
export type AuthFailureKind =
  'unauthorized' | 'rejected' | 'notFound' | 'conflict' | 'throttled' | 'unknown'
