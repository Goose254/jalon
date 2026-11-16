// -- Imports bibliothèques --
import type { Request, Response } from 'express'

// -- Imports internes --
import { isSessionId } from './session.service.js'
import type { Env } from '../config/env.js'
import { authCookieOptions, readUniqueCookie } from '../security/cookies.js'

type CookieConfig = Pick<Env, 'SESSION_COOKIE_NAME' | 'SESSION_COOKIE_SECURE'>

/**
 * Identifiant de session porté par la requête, ou `null` : le nom doit apparaître une seule fois et la
 * valeur avoir exactement la forme d'un identifiant.
 */
export const readSessionId = (request: Request, config: CookieConfig): string | null => {
  const value = readUniqueCookie(request, config.SESSION_COOKIE_NAME)

  return isSessionId(value) ? value : null
}

/** Pose le cookie de session : cookie de navigateur, sans date d'expiration (le serveur fait foi). */
export const setSessionCookie = (response: Response, config: CookieConfig, id: string): void => {
  response.cookie(config.SESSION_COOKIE_NAME, id, authCookieOptions(config.SESSION_COOKIE_SECURE))
}

/** Efface le cookie de session avec les attributs de la pose. */
export const clearSessionCookie = (response: Response, config: CookieConfig): void => {
  response.clearCookie(config.SESSION_COOKIE_NAME, authCookieOptions(config.SESSION_COOKIE_SECURE))
}
