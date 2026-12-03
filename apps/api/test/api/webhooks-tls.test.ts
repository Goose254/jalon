import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { backoffMs, MAX_ATTEMPTS } from '../../src/webhooks/delivery-policy.js'
import { createAuthority, issueLeaf, loadAuthority } from '../support/test-ca.js'
import type { Leaf } from '../support/test-ca.js'
import { createIssue } from '../support/tickets.js'
import { startTlsReceiver } from '../support/tls-receiver.js'
import type { TlsReceiver } from '../support/tls-receiver.js'
import { TEST_CA_NAME } from '../support/tls-setup.js'
import { signatureMatches } from '../support/webhook-receiver.js'
import { startWebhookHarness } from '../support/webhooks.js'
import type { WebhookHarness } from '../support/webhooks.js'

const PERMISSIVE = { requireHttps: false, allowPrivateNetworks: true }
const NO_PRIVATE = { requireHttps: false, allowPrivateNetworks: false }
const HOUR = 60 * 60 * 1000

/** L'autorité que la suite déclare de confiance (`NODE_EXTRA_CA_CERTS`), refaite depuis ses fichiers. */
const trusted = () => {
  const dir = process.env['JALON_TEST_TLS_DIR'] ?? ''

  return loadAuthority(
    TEST_CA_NAME,
    readFileSync(join(dir, 'ca.key'), 'utf8'),
    readFileSync(join(dir, 'ca.pem'), 'utf8'),
  )
}

describe('webhooks : livraison par HTTPS', () => {
  let h: WebhookHarness
  let receiver: TlsReceiver | null = null

  beforeAll(async () => {
    h = await startWebhookHarness('WHT')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    await receiver?.close()
    receiver = null
    await h.clean()
  })

  /** Un récepteur HTTPS avec ce certificat et un webhook qui y pointe, puis un changement remis à l'outbox. */
  const arrange = async (leaf: Leaf, host = '127.0.0.1') => {
    receiver = await startTlsReceiver(leaf)
    h.tuning.policy = PERMISSIVE
    await h.allow(host === '127.0.0.1' ? receiver.host : `${host}:${receiver.port}`)
    const hook = await h.hook({ url: `https://${host}:${receiver.port}/hook` })
    await createIssue(h.context, h.world, h.world.member)
    await h.dispatcher.drain()

    return hook
  }
  const row = async (id: string) => (await h.rows(id))[0]
  const names = ['127.0.0.1']

  it('une chaîne valide, signée par une autorité de confiance, livre', async () => {
    const hook = await arrange(issueLeaf(trusted(), { hosts: names }))

    await h.worker.drain()

    expect(await row(hook.id)).toMatchObject({
      state: 'done',
      responseStatus: 200,
      lastError: null,
    })
    const [request] = receiver?.requests ?? []
    expect(request?.headers['jalon-event']).toBe('issue.created')
    expect(
      signatureMatches(
        hook.secret,
        String(request?.headers['jalon-timestamp']),
        request?.body ?? '',
        String(request?.headers['jalon-signature']),
      ),
    ).toBe(true)
  })

  it.each([
    [
      'une autorité inconnue',
      () => issueLeaf(createAuthority('Autorite inconnue'), { hosts: names }),
    ],
    [
      'un certificat échu',
      () =>
        issueLeaf(trusted(), {
          hosts: names,
          notBefore: new Date(Date.now() - 48 * HOUR),
          notAfter: new Date(Date.now() - HOUR),
        }),
    ],
    [
      'un certificat pour un autre nom',
      () => issueLeaf(trusted(), { hosts: ['other.example.com'] }),
    ],
  ])(
    '%s : refusé avec le code tls, réessayé selon la règle, abandonné au maximum',
    async (_name, make) => {
      const hook = await arrange(make())
      const now = new Date()

      await h.worker.runOnce(now)

      expect(await row(hook.id)).toMatchObject({
        state: 'pending',
        attempts: 1,
        lastError: 'tls',
        responseStatus: null,
      })
      expect((await row(hook.id))?.nextAttemptAt.getTime()).toBe(now.getTime() + backoffMs(1))
      expect(receiver?.requests).toEqual([])

      let at = now.getTime()
      for (let attempt = 2; attempt <= MAX_ATTEMPTS; attempt += 1) {
        at += 3 * HOUR
        await h.worker.runOnce(new Date(at))
      }
      expect(await row(hook.id)).toMatchObject({
        state: 'dead',
        attempts: MAX_ATTEMPTS,
        lastError: 'tls',
      })
      expect(receiver?.requests).toEqual([])
    },
  )

  it("l'adresse jointe reste contrôlée : un nom qui mène à une adresse privée est refusé avant la poignée de main", async () => {
    h.tuning.lookup = (_hostname, options, callback) => {
      if (options.all === true) {
        callback(null, [{ address: '127.0.0.1', family: 4 }])
      } else {
        callback(null, '127.0.0.1', 4)
      }
    }
    const hook = await arrange(
      issueLeaf(trusted(), { hosts: ['hooks.example.com'] }),
      'hooks.example.com',
    )

    await h.worker.drain()
    expect(await row(hook.id)).toMatchObject({ state: 'done' })
    const connected = receiver?.connections() ?? 0
    expect(connected).toBeGreaterThan(0)

    h.tuning.policy = NO_PRIVATE
    await createIssue(h.context, h.world, h.world.member)
    await h.worker.drain()

    const rows = await h.rows(hook.id)
    expect(rows.map((entry) => [entry.state, entry.lastError])).toEqual([
      ['done', null],
      ['dead', 'address_refused'],
    ])
    expect(receiver?.connections()).toBe(connected)
  })
})
