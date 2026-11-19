import request from 'supertest'

import { cookiePair, csrfPost, PASSWORD, totpCode } from './accounts.js'
import type { AccountsContext, SeededAccount } from './accounts.js'
import type { SoftwareAuthenticator } from './software-authenticator.js'
import { TEST_APP_ORIGIN } from './test-env.js'

/**
 * Requête authentifiée qui passe la garde CSRF, pour les routes du compte. Les routes des clés d'accès portent le mot
 * de passe actuel (que le corps ajouté ensuite complète) ; `currentPassword` en choisit un autre.
 */
export const accountRequest = (
  context: AccountsContext,
  method: 'post' | 'delete',
  path: string,
  session: string,
  currentPassword: string = PASSWORD,
): request.Test => {
  const test = request(context.server())
    [method](path)
    .set('X-Jalon-CSRF', '1')
    .set('Origin', TEST_APP_ORIGIN)
    .set('Cookie', session)

  return path.startsWith('/api/account/passkeys') ? test.send({ currentPassword }) : test
}

/** Mot de passe puis code de l'authentificateur : renvoie le cookie de la session ouverte (un pas différent pour une seconde session). */
export const signInWithTotp = async (
  context: AccountsContext,
  account: SeededAccount,
  offsetSteps = 0,
): Promise<string> => {
  const login = await csrfPost(context.server(), '/api/auth/login').send({
    email: account.email,
    password: PASSWORD,
  })
  const totp = await csrfPost(
    context.server(),
    '/api/auth/login/totp',
    cookiePair(login, 'jalon_pending')!,
  ).send({ code: totpCode(account.secret, offsetSteps) })

  return cookiePair(totp, 'jalon_sid')!
}

/** Inscrit l'authentificateur logiciel sur le compte connecté ; renvoie la réponse de la vérification. */
export const addPasskey = async (
  context: AccountsContext,
  session: string,
  authenticator: SoftwareAuthenticator,
  name?: string,
): Promise<request.Response> => {
  const options = await accountRequest(context, 'post', '/api/account/passkeys/options', session)

  return accountRequest(context, 'post', '/api/account/passkeys/verify', session).send({
    response: authenticator.register(options.body),
    ...(name === undefined ? {} : { name }),
  })
}

/** Mot de passe accepté : renvoie le cookie de l'étape de connexion et la réponse. */
export const firstFactorFor = async (
  context: AccountsContext,
  email: string,
  password: string = PASSWORD,
): Promise<{ cookie: string; factors: string[] }> => {
  const response = await csrfPost(context.server(), '/api/auth/login').send({
    email,
    password,
  })

  return { cookie: cookiePair(response, 'jalon_pending')!, factors: response.body.factors }
}
