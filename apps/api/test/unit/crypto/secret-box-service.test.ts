import { describe, expect, it } from 'vitest'

import type { Env } from '../../../src/config/env.js'
import { seal } from '../../../src/crypto/secret-box.js'
import { SecretBoxService } from '../../../src/crypto/secret-box.service.js'

const key = (byte: number): Buffer => Buffer.alloc(32, byte)

const service = (current?: number, previous?: number): SecretBoxService =>
  new SecretBoxService({
    APP_ENCRYPTION_KEY: current === undefined ? undefined : key(current).toString('base64'),
    APP_ENCRYPTION_KEY_PREVIOUS:
      previous === undefined ? undefined : key(previous).toString('base64'),
  } as Env)

describe('SecretBoxService : clé actuelle et ancienne clé', () => {
  it('ouvre avec la clé actuelle d abord, puis avec l ancienne', () => {
    const box = service(2, 1)

    expect(box.open(seal('a', key(2)))).toBe('a')
    expect(box.open(seal('b', key(1)))).toBe('b')
    expect(() => box.open(seal('c', key(3)))).toThrow()
  })

  it('dit quelle clé ouvre une valeur', () => {
    const box = service(2, 1)

    expect(box.stateOf(seal('a', key(2)))).toBe('current')
    expect(box.stateOf(seal('a', key(1)))).toBe('previous')
    expect(box.stateOf(seal('a', key(3)))).toBe('unreadable')
    expect(box.stateOf('pas-une-valeur')).toBe('unreadable')
  })

  it('sans ancienne clé, seule la clé actuelle ouvre', () => {
    const box = service(2)

    expect(box.hasPreviousKey()).toBe(false)
    expect(box.stateOf(seal('a', key(1)))).toBe('unreadable')
    expect(() => box.open(seal('a', key(1)))).toThrow()
  })

  it('ne chiffre qu avec la clé actuelle', () => {
    expect(service(2, 1).stateOf(service(2, 1).seal('a'))).toBe('current')
    expect(service(2).stateOf(service(2, 1).seal('a'))).toBe('current')
  })

  it('sans clé actuelle, tout échoue', () => {
    expect(() => service().seal('a')).toThrow(/APP_ENCRYPTION_KEY/)
    expect(() => service().stateOf('v1.x')).toThrow(/APP_ENCRYPTION_KEY/)
  })
})
