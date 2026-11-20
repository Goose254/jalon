import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'

describe('connexion par le fournisseur : non configurée', () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  it('annonce le mot de passe seul', async () => {
    const response = await request(context.server()).get('/api/auth/methods')

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ password: true, gitlab: false, ssoLabel: 'GitLab' })
  })

  it('répond 404 au départ et au retour', async () => {
    const start = await request(context.server()).get('/api/auth/oidc/start')
    const callback = await request(context.server()).get('/api/auth/oidc/callback')

    expect([start.status, callback.status]).toEqual([404, 404])
  })
})
