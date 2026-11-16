// -- Imports bibliothèques --
import type { CookieOptions, Request } from 'express'

/**
 * Valeur du cookie demandé, ou `null`. Le nom doit apparaître une seule fois : un doublon est
 * ambigu, donc refusé.
 */
export const readUniqueCookie = (request: Request, name: string): string | null => {
  const header = request.headers.cookie
  if (typeof header !== 'string') {
    return null
  }
  const values: string[] = []
  for (const part of header.split(';')) {
    const separator = part.indexOf('=')
    if (separator !== -1 && part.slice(0, separator).trim() === name) {
      values.push(part.slice(separator + 1).trim())
    }
  }
  const [only] = values

  return values.length === 1 && only !== undefined ? only : null
}

/**
 * Attributs des cookies d'authentification : HttpOnly, Lax (le retour OIDC est une navigation de
 * premier niveau), toute l'application. Les mêmes à la pose et à l'effacement, sans quoi le
 * navigateur garde le cookie.
 */
export const authCookieOptions = (secure: boolean): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  path: '/',
  secure,
})
