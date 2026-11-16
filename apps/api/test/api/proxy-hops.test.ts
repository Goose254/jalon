import type request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp, csrfPost, PASSWORD } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { flushTestValkey } from '../support/valkey-test.js'

describe('TRUSTED_PROXY_HOPS à 1', () => {
  let context: AccountsContext

  beforeAll(async () => {
    process.env['TRUSTED_PROXY_HOPS'] = '1'
    try {
      context = await createAccountsApp()
    } finally {
      process.env['TRUSTED_PROXY_HOPS'] = '0'
    }
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await flushTestValkey(context.valkey.client)
  })

  const attempt = (index: number, forwarded: string): request.Test =>
    csrfPost(context.server(), '/api/auth/login')
      .set('X-Forwarded-For', forwarded)
      .send({ email: `inconnu-${index}@example.test`, password: PASSWORD })

  it("compte l'adresse ajoutée par le relais, pas celles que le client a écrites à gauche", async () => {
    const statuses: number[] = []
    for (let index = 0; index < 11; index += 1) {
      statuses.push((await attempt(index, `198.51.100.${index}, 203.0.113.50`)).status)
    }

    expect(statuses.at(-1)).toBe(429)
  })

  it('sépare deux clients que le relais distingue', async () => {
    for (let index = 0; index < 10; index += 1) {
      await attempt(index, '203.0.113.50')
    }

    expect((await attempt(10, '203.0.113.50')).status).toBe(429)
    expect((await attempt(11, '203.0.113.51')).status).toBe(401)
  })

  it("retombe sur la socket quand l'en-tête manque", async () => {
    const statuses: number[] = []
    for (let index = 0; index < 11; index += 1) {
      statuses.push(
        (
          await csrfPost(context.server(), '/api/auth/login').send({
            email: `inconnu-${index}@example.test`,
            password: PASSWORD,
          })
        ).status,
      )
    }

    expect(statuses.at(-1)).toBe(429)
  })
})
