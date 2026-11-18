/** Une adresse coupée en trois : ce qui précède l'hôte, l'hôte (avec son port), et ce qui suit. */
export type SplitUrl = { head: string; host: string; tail: string }

/** Coupe une adresse pour mettre son hôte en valeur ; une adresse illisible reste entière en queue. */
export const splitUrl = (url: string): SplitUrl => {
  try {
    const parsed: URL = new URL(url)
    const rest: string = `${parsed.pathname === '/' ? '' : parsed.pathname}${parsed.search}`

    return { head: `${parsed.protocol}//`, host: parsed.host, tail: rest }
  } catch {
    return { head: '', host: '', tail: url }
  }
}

/** Codes d'erreur d'une livraison qui ont leur texte ; les autres tombent sur le texte général. */
export const DELIVERY_ERROR_CODES = [
  'webhook_disabled',
  'page_restricted',
  'destination_not_allowed',
  'address_refused',
  'redirect',
  'timeout',
  'network',
  'internal',
] as const

export type DeliveryErrorCode = (typeof DELIVERY_ERROR_CODES)[number]

/** Forme du code d'erreur à traduire : un code nommé, `http_<statut>`, ou rien. */
export type DeliveryErrorKind =
  | { kind: 'named'; code: DeliveryErrorCode }
  | { kind: 'http'; status: number }
  | { kind: 'unknown' }
  | { kind: 'none' }

/** Classe un code d'erreur de livraison. */
export const classifyDeliveryError = (error: string | null): DeliveryErrorKind => {
  if (error === null) {
    return { kind: 'none' }
  }
  const code: DeliveryErrorCode | undefined = DELIVERY_ERROR_CODES.find(
    (known: DeliveryErrorCode): boolean => known === error,
  )
  if (code !== undefined) {
    return { kind: 'named', code }
  }
  const status: RegExpExecArray | null = /^http_(\d{3})$/.exec(error)

  return status === null ? { kind: 'unknown' } : { kind: 'http', status: Number(status[1]) }
}
