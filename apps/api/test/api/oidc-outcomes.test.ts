import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { seedActiveAccount } from '../support/accounts.js'
import {
  cleanOidcData,
  closeOidcApp,
  createOidcApp,
  oidcIdentity,
  signInWithProvider,
} from '../support/oidc.js'
import type { OidcContext } from '../support/oidc.js'

describe('connexion par le fournisseur : issues sans énumération', () => {
  let context: OidcContext

  beforeAll(async () => {
    context = await createOidcApp()
  })

  afterAll(async () => {
    await closeOidcApp(context)
  })

  afterEach(() => cleanOidcData(context))

  it('une adresse qui a un compte et une adresse inconnue reçoivent la même redirection, le même corps et les mêmes cookies', async () => {
    await seedActiveAccount({ ...context, mail: context.mail } as never, 'existant@example.test')

    const known = await signInWithProvider(context, {
      identity: oidcIdentity('7001', 'existant@example.test'),
    })
    const unknown = await signInWithProvider(context, {
      identity: oidcIdentity('7002', 'inconnu@example.test'),
    })

    expect(known.callback.status).toBe(unknown.callback.status)
    expect(known.callback.headers['location']).toBe(unknown.callback.headers['location'])
    expect(known.callback.headers['location']).toContain('/connexion?sso=demande')
    expect(known.callback.text).toBe(unknown.callback.text)
    expect(known.callback.headers['set-cookie']).toEqual(unknown.callback.headers['set-cookie'])
    expect([known.session, unknown.session]).toEqual([null, null])
  })

  it("le même passage répété ne change pas l'issue : toujours « demande », jamais « refus »", async () => {
    await seedActiveAccount({ ...context, mail: context.mail } as never, 'existant@example.test')
    const identity = oidcIdentity('7003', 'existant@example.test')

    const first = await signInWithProvider(context, { identity })
    const second = await signInWithProvider(context, { identity })

    expect(second.callback.headers['location']).toBe(first.callback.headers['location'])
  })
})
