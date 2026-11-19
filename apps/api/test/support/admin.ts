import request from 'supertest'

import { seedActiveAccount } from './accounts.js'
import type { AccountsContext, SeededAccount } from './accounts.js'
import { signInWithTotp } from './passkeys.js'
import { TEST_APP_ORIGIN } from './test-env.js'

export type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'

/** Requête qui passe la garde CSRF, avec la session donnée si elle existe. */
export const call = (
  context: AccountsContext,
  method: Method,
  path: string,
  session?: string,
): request.Test => {
  const test = request(context.server())
    [method](path)
    .set('X-Jalon-CSRF', '1')
    .set('Origin', context.origin ?? TEST_APP_ORIGIN)

  return session === undefined ? test : test.set('Cookie', session)
}

export type SignedIn = SeededAccount & { session: string }

/** Compte actif connecté ; `admin` en fait un administrateur d'instance. */
export const signedIn = async (
  context: AccountsContext,
  email: string,
  admin = false,
): Promise<SignedIn> => {
  const account = await seedActiveAccount(context, email, { admin })

  return { ...account, session: await signInWithTotp(context, account) }
}

/** Valeur brute de l'identifiant de session portée par un cookie `nom=valeur`. */
export const rawSessionId = (cookie: string): string => cookie.split('=')[1] ?? ''
