import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AddressRefusal } from '../../../src/outbound/address-policy.js'
import { guardedFetch } from '../../../src/outbound/guarded-fetch.js'

const OPEN = { requireHttps: false, allowPrivateNetworks: true }
const PRODUCTION = { requireHttps: true, allowPrivateNetworks: false }

describe('transport gardé des appels sortants', () => {
  let server: Server
  let base: string

  beforeAll(async () => {
    server = createServer((request, response) => {
      if (request.url === '/empty') {
        response.writeHead(204).end()
      } else if (request.url === '/slow') {
        setTimeout(() => response.end('late'), 1000)
      } else {
        const chunks: Buffer[] = []
        request.on('data', (chunk: Buffer) => chunks.push(chunk))
        request.on('end', () =>
          response
            .writeHead(201, { 'Content-Type': 'application/json', 'X-Seen': request.method ?? '' })
            .end(
              JSON.stringify({
                body: Buffer.concat(chunks).toString(),
                token: request.headers['private-token'],
              }),
            ),
        )
      }
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  it('envoie la méthode, les en-têtes et le corps, et rend un Response lisible', async () => {
    const response = await guardedFetch(OPEN)(new URL(`${base}/x`), {
      method: 'POST',
      headers: { 'PRIVATE-TOKEN': 'secret', 'Content-Type': 'application/json' },
      body: '{"a":1}',
    })

    expect(response.status).toBe(201)
    expect(response.headers.get('x-seen')).toBe('POST')
    expect(await response.json()).toEqual({ body: '{"a":1}', token: 'secret' })
  })

  it('envoie les en-têtes donnés en objet Headers et un corps de formulaire', async () => {
    const response = await guardedFetch(OPEN)(new URL(`${base}/x`), {
      method: 'POST',
      headers: new Headers({
        'PRIVATE-TOKEN': 'secret-2',
        'Content-Type': 'application/x-www-form-urlencoded',
      }),
      body: new URLSearchParams({ a: '1', b: 'deux mots' }),
    })

    expect(await response.json()).toEqual({ body: 'a=1&b=deux+mots', token: 'secret-2' })
  })

  it('rend une réponse sans corps pour un 204', async () => {
    const response = await guardedFetch(OPEN)(new URL(`${base}/empty`))

    expect(response.status).toBe(204)
    expect(await response.text()).toBe('')
  })

  it("s'interrompt sur le signal d'annulation", async () => {
    await expect(
      guardedFetch(OPEN)(new URL(`${base}/slow`), { signal: AbortSignal.timeout(100) }),
    ).rejects.toBeDefined()
  })

  it('refuse une adresse littérale interne avant de se connecter, en production', async () => {
    await expect(guardedFetch(PRODUCTION)(new URL(`${base}/x`))).rejects.toBeInstanceOf(
      AddressRefusal,
    )
  })
})
