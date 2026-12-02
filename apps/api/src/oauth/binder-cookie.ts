// -- Imports bibliothèques --
import type { Request, Response } from 'express'

// -- Imports internes --
import type { Env } from '../config/env.js'
import { generateToken, isToken } from '../crypto/token.js'
import { authCookieOptions, readUniqueCookie } from '../security/cookies.js'

type CookieConfig = Pick<Env, 'SESSION_COOKIE_NAME' | 'SESSION_COOKIE_SECURE'>

/** Durée du témoin : celle d'une demande d'autorisation, arrondie à la hausse. */
const BINDER_MAX_AGE_MS = 15 * 60 * 1000

/**
 * Nom du témoin qui lie une demande d'autorisation au navigateur qui l'a ouverte. Il dérive du nom du cookie de session :
 * il en garde le préfixe `__Host-` de la production, et donc ses attributs (sécurisé, tout le site, sans domaine).
 */
const binderName = (config: CookieConfig): string => `${config.SESSION_COOKIE_NAME}_oauth`

/** Le témoin du navigateur, ou `null` : absent, en double ou mal formé. */
export const readBinder = (request: Request, config: CookieConfig): string | null => {
  const value = readUniqueCookie(request, binderName(config))

  return isToken(value) ? value : null
}

/**
 * Le témoin du navigateur, posé s'il manque. Un même navigateur garde le même témoin pour ses demandes successives ;
 * il ne vaut rien seul : il faut aussi l'identifiant de la demande et une session.
 */
export const ensureBinder = (
  request: Request,
  response: Response,
  config: CookieConfig,
): string => {
  const binder = readBinder(request, config) ?? generateToken()
  response.cookie(binderName(config), binder, {
    ...authCookieOptions(config.SESSION_COOKIE_SECURE),
    maxAge: BINDER_MAX_AGE_MS,
  })

  return binder
}
