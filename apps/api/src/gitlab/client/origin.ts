/** L'adresse quand elle est en http(s) sur l'origine donnée, sinon `null` : on n'affiche jamais une adresse d'ailleurs. */
export const onOrigin = (address: string | null | undefined, origin: string): string | null => {
  if (address === null || address === undefined) {
    return null
  }
  try {
    const url = new URL(address)

    return url.origin === origin && (url.protocol === 'https:' || url.protocol === 'http:')
      ? url.href
      : null
  } catch {
    return null
  }
}
