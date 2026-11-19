import type { LookupFunction } from 'node:net'

import { describe, expect, it } from 'vitest'

import {
  AddressRefusal,
  checkAddress,
  checkResolvedHost,
  isInternalAddress,
  isLocalOnlyHost,
} from '../../../src/outbound/address-policy.js'
import { guardedLookup } from '../../../src/outbound/guarded-lookup.js'

const PRODUCTION = { requireHttps: true, allowPrivateNetworks: false }
const PERMISSIVE = { requireHttps: false, allowPrivateNetworks: true }

const refusal = (raw: string, policy = PRODUCTION): string | null => {
  try {
    checkAddress(raw, policy)

    return null
  } catch (error) {
    return error instanceof AddressRefusal ? error.code : 'other'
  }
}

/** Adresses refusées en production, sous toutes les écritures qu'un analyseur d'URL accepte. */
const REFUSED_LITERALS: readonly string[] = [
  'https://127.0.0.1/',
  'https://127.255.255.254/',
  'https://0.0.0.0/',
  'https://10.1.2.3/',
  'https://172.16.0.1/',
  'https://172.31.255.255/',
  'https://192.168.1.1/',
  'https://169.254.169.254/',
  'https://100.64.0.1/',
  'https://100.127.255.255/',
  'https://198.18.0.1/',
  'https://192.0.2.10/',
  'https://198.51.100.7/',
  'https://203.0.113.9/',
  'https://224.0.0.1/',
  'https://255.255.255.255/',
  'https://[::1]/',
  'https://[::]/',
  'https://[fe80::1]/',
  'https://[fd00::1]/',
  'https://[fc00::1]/',
  'https://[ff02::1]/',
  'https://[2001:db8::1]/',
  'https://[::ffff:127.0.0.1]/',
  'https://[::ffff:7f00:1]/',
  'https://[::ffff:10.0.0.1]/',
  'https://[::ffff:a00:1]/',
  'https://[::ffff:169.254.169.254]/',
  'https://[::ffff:a9fe:a9fe]/',
  'https://[0:0:0:0:0:ffff:7f00:1]/',
  'https://[::127.0.0.1]/',
  'https://[::7f00:1]/',
  'https://[64:ff9b::127.0.0.1]/',
  'https://[64:ff9b::7f00:1]/',
  'https://[64:ff9b::a00:1]/',
  'https://[64:ff9b::a9fe:a9fe]/',
  'https://[64:ff9b:1::1]/',
  'https://[2002:7f00:1::1]/',
  'https://[2002:a00:1::]/',
  'https://[2001:0:4136:e378:8000:63bf:3fff:fdd2]/',
  'https://2130706433/',
  'https://0x7f000001/',
  'https://0x7f.0.0.1/',
  'https://0177.0.0.1/',
  'https://017700000001/',
  'https://127.1/',
  'https://167772161/',
  'https://localhost/',
  'https://localhost./',
  'https://LOCALHOST/',
  'https://app.localhost/',
]

describe("politique d'adresse des appels sortants", () => {
  it.each(REFUSED_LITERALS)('refuse %s en production', (raw) => {
    expect(refusal(raw)).toBe('private_network')
  })

  it.each([
    'https://8.8.8.8/',
    'https://93.184.216.34/',
    'https://172.32.0.1/',
    'https://100.128.0.1/',
    'https://192.169.0.1/',
    'https://[2606:4700:4700::1111]/',
    'https://[::ffff:8.8.8.8]/',
    'https://[64:ff9b::808:808]/',
    'https://hooks.example.com/',
  ])('accepte %s', (raw) => {
    expect(refusal(raw)).toBeNull()
  })

  it('accepte les adresses internes quand les réseaux privés sont autorisés', () => {
    for (const raw of REFUSED_LITERALS) {
      expect(refusal(raw, PERMISSIVE), raw).toBeNull()
    }
  })

  it("distingue l'hôte joint par la seule machine locale du réseau privé", () => {
    for (const host of ['localhost', 'a.localhost', '127.0.0.1', '[::1]', '[::ffff:7f00:1]']) {
      expect(isLocalOnlyHost(host), host).toBe(true)
    }
    for (const host of ['10.0.0.1', '192.168.1.1', '[fd00::1]', 'gitlab.example.com']) {
      expect(isLocalOnlyHost(host), host).toBe(false)
    }
  })

  it('ne juge pas un nom comme une adresse', () => {
    expect(isInternalAddress('gitlab.example.com')).toBe(false)
  })
})

const resolving =
  (...addresses: string[]): LookupFunction =>
  (_hostname, options, callback) => {
    if (options.all === true) {
      callback(
        null,
        addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })),
      )
    } else {
      callback(null, addresses[0] ?? '', addresses[0]?.includes(':') ? 6 : 4)
    }
  }

const outcomeOf = (lookup: LookupFunction): Promise<Error | null> =>
  new Promise((resolve) => {
    guardedLookup(PRODUCTION, lookup)('hooks.example.com', { all: true } as never, (error) =>
      resolve(error),
    )
  })

describe('résolution de noms', () => {
  it.each([
    '127.0.0.1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:a9fe:a9fe',
    '64:ff9b::7f00:1',
    '64:ff9b::a00:1',
    '2002:7f00:1::1',
    '::7f00:1',
    'fe80::1',
    '100.64.0.9',
  ])('refuse un nom qui se résout en %s au moment de la connexion', async (address) => {
    expect(await outcomeOf(resolving(address))).toBeInstanceOf(AddressRefusal)
  })

  it('laisse passer un nom qui se résout en adresses publiques', async () => {
    expect(await outcomeOf(resolving('93.184.216.34', '2606:4700:4700::1111'))).toBeNull()
  })

  it('refuse une adresse littérale dans le contrôle de l hôte, avant toute résolution', async () => {
    for (const host of ['127.0.0.1', '[::ffff:7f00:1]', '0x7f.1', 'localhost']) {
      await expect(checkResolvedHost(host, PRODUCTION), host).rejects.toBeInstanceOf(AddressRefusal)
    }
    await expect(checkResolvedHost('127.0.0.1', PERMISSIVE)).resolves.toBeUndefined()
    await expect(checkResolvedHost('8.8.8.8', PRODUCTION)).resolves.toBeUndefined()
  })

  it('refuse quand le nom ne se résout pas, au lieu de le laisser passer', async () => {
    await expect(checkResolvedHost('absent.invalid', PRODUCTION)).rejects.toBeInstanceOf(
      AddressRefusal,
    )
  })
})
