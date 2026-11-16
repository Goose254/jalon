// -- Imports bibliothèques --
import type { Request, Response } from 'express'

// -- Imports internes --
import type { Env } from '../config/env.js'
import { isToken } from '../crypto/token.js'
import { authCookieOptions, readUniqueCookie } from '../security/cookies.js'

type PendingCookieConfig = Pick<Env, 'PENDING_COOKIE_NAME' | 'SESSION_COOKIE_SECURE'>

/** Identifiant de l'état en attente porté par la requête, ou `null` (absent, en double ou mal formé). */
export const readPendingId = (request: Request, config: PendingCookieConfig): string | null => {
  const value = readUniqueCookie(request, config.PENDING_COOKIE_NAME)

  return isToken(value) ? value : null
}

/** Pose le cookie d'état en attente : cookie de navigateur, le serveur fait foi pour l'échéance. */
export const setPendingCookie = (
  response: Response,
  config: PendingCookieConfig,
  id: string,
): void => {
  response.cookie(config.PENDING_COOKIE_NAME, id, authCookieOptions(config.SESSION_COOKIE_SECURE))
}

/** Efface le cookie d'état en attente avec les attributs de la pose. */
export const clearPendingCookie = (response: Response, config: PendingCookieConfig): void => {
  response.clearCookie(config.PENDING_COOKIE_NAME, authCookieOptions(config.SESSION_COOKIE_SECURE))
}
