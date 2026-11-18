import type { LookupFunction } from 'node:net'

import { describe, expect, it } from 'vitest'

import { AddressRefusal } from '../../../src/outbound/address-policy.js'
import { guardedLookup } from '../../../src/outbound/guarded-lookup.js'
import { outboundPolicyOf } from '../../../src/outbound/outbound-policy.js'

const resolving =
  (...addresses: string[]): LookupFunction =>
  (_hostname, options, callback) => {
    if (options.all === true) {
      callback(
        null,
        addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })),
      )
    } else {
      callback(null, addresses[0] ?? '', 4)
    }
  }

const run = (
  lookup: LookupFunction,
  all: boolean,
): Promise<{ error: Error | null; address: unknown }> =>
  new Promise((resolve) => {
    lookup('hooks.example.com', { all } as never, (error, address) => resolve({ error, address }))
  })

const PRODUCTION = { requireHttps: true, allowPrivateNetworks: false }

describe('résolution gardée des appels sortants', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '192.168.0.9',
    '172.16.0.1',
    '169.254.1.1',
    '::1',
    'fd00::1',
    '::ffff:10.0.0.1',
  ])('refuse %s en production, sur la forme unique comme sur la liste', async (address) => {
    for (const all of [false, true]) {
      const { error } = await run(guardedLookup(PRODUCTION, resolving(address)), all)
      expect(error).toBeInstanceOf(AddressRefusal)
    }
  })

  it("refuse la liste dès qu'une adresse est interne", async () => {
    const { error } = await run(
      guardedLookup(PRODUCTION, resolving('93.184.216.34', '10.0.0.1')),
      true,
    )

    expect(error).toBeInstanceOf(AddressRefusal)
  })

  it('laisse passer une adresse publique, et tout quand les réseaux privés sont permis', async () => {
    expect(
      (await run(guardedLookup(PRODUCTION, resolving('93.184.216.34')), false)).error,
    ).toBeNull()
    const permissive = { requireHttps: true, allowPrivateNetworks: true }
    expect((await run(guardedLookup(permissive, resolving('127.0.0.1')), true)).error).toBeNull()
  })

  it("laisse remonter l'erreur de la résolution", async () => {
    const failing: LookupFunction = (_hostname, _options, callback) =>
      callback(new Error('ENOTFOUND') as NodeJS.ErrnoException, '', 4)

    expect((await run(guardedLookup(PRODUCTION, failing), false)).error?.message).toBe('ENOTFOUND')
  })
})

describe('politique des appels sortants', () => {
  it("la nouvelle variable prime sur l'ancienne, qui reste lue en son absence", () => {
    const base = { NODE_ENV: 'production' as const }

    expect(outboundPolicyOf({ ...base })).toEqual(PRODUCTION)
    expect(
      outboundPolicyOf({ ...base, GITLAB_ALLOW_PRIVATE_NETWORKS: true }).allowPrivateNetworks,
    ).toBe(true)
    expect(
      outboundPolicyOf({ ...base, OUTBOUND_ALLOW_PRIVATE_NETWORKS: true }).allowPrivateNetworks,
    ).toBe(true)
    expect(
      outboundPolicyOf({
        ...base,
        OUTBOUND_ALLOW_PRIVATE_NETWORKS: false,
        GITLAB_ALLOW_PRIVATE_NETWORKS: true,
      }).allowPrivateNetworks,
    ).toBe(false)
    expect(outboundPolicyOf({ NODE_ENV: 'development' })).toEqual({
      requireHttps: false,
      allowPrivateNetworks: true,
    })
  })
})
