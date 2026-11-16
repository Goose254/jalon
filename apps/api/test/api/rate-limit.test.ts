import { Test } from '@nestjs/testing'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { ConfigModule } from '../../src/config/config.module.js'
import { hashToken } from '../../src/crypto/token.js'
import { RateLimitService } from '../../src/rate-limit/rate-limit.service.js'
import { ValkeyModule } from '../../src/valkey/valkey.module.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'
import { flushTestValkey } from '../support/valkey-test.js'

describe('RateLimitService', () => {
  let limits: RateLimitService
  let valkey: ValkeyService
  let close: () => Promise<void>

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, ValkeyModule],
      providers: [RateLimitService],
    }).compile()
    await moduleRef.init()
    limits = moduleRef.get(RateLimitService)
    valkey = moduleRef.get(ValkeyService)
    close = () => moduleRef.close()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await flushTestValkey(valkey.client)
  })

  afterAll(async () => {
    await close()
  })

  it("autorise jusqu'à la limite dans la fenêtre puis refuse", async () => {
    const results: boolean[] = []
    for (let attempt = 0; attempt < 5; attempt += 1) {
      results.push(await limits.allow('test', 'sujet', 3, 60_000))
    }

    expect(results).toEqual([true, true, true, false, false])
  })

  it('compte séparément chaque sujet et chaque portée', async () => {
    await limits.allow('test', 'a', 1, 60_000)

    expect(await limits.allow('test', 'a', 1, 60_000)).toBe(false)
    expect(await limits.allow('test', 'b', 1, 60_000)).toBe(true)
    expect(await limits.allow('autre', 'a', 1, 60_000)).toBe(true)
  })

  it("pose l'expiration à la première tentative et ne la repousse pas", async () => {
    await limits.allow('test', 'sujet', 5, 60_000)
    const [key] = await valkey.client.keys('jalon:rl:test:*')
    const first = await valkey.client.pttl(key!)
    await limits.allow('test', 'sujet', 5, 60_000)

    expect(first).toBeGreaterThan(50_000)
    expect(await valkey.client.pttl(key!)).toBeLessThanOrEqual(first)
  })

  it('repart à zéro quand la fenêtre est écoulée', async () => {
    await limits.allow('test', 'sujet', 1, 50)
    expect(await limits.allow('test', 'sujet', 1, 50)).toBe(false)
    await new Promise((resolve) => setTimeout(resolve, 80))

    expect(await limits.allow('test', 'sujet', 1, 50)).toBe(true)
  })

  it("n'écrit ni adresse ni courriel en clair dans les clés", async () => {
    await limits.allow('password-ip', '203.0.113.9', 5, 60_000)
    await limits.recordFailure('camille@example.test')

    const keys = (await valkey.client.keys('*')).join('\n')

    expect(keys).not.toContain('203.0.113.9')
    expect(keys).not.toContain('camille')
  })

  describe('verrou de compte', () => {
    it('double le délai à chaque échec, plafonné', async () => {
      const account = 'camille@example.test'
      const delays: number[] = []
      for (let failure = 0; failure < 3; failure += 1) {
        await limits.recordFailure(account)
        const [lock] = await valkey.client.keys('jalon:rl:lock:*')
        delays.push(await valkey.client.pttl(lock!))
      }

      expect(await limits.isLocked(account)).toBe(true)
      expect(delays[0]).toBeGreaterThan(1500)
      expect(delays[0]).toBeLessThanOrEqual(2000)
      expect(delays[1]).toBeGreaterThan(3500)
      expect(delays[1]).toBeLessThanOrEqual(4000)
      expect(delays[2]).toBeGreaterThan(7500)
      expect(delays[2]).toBeLessThanOrEqual(8000)
    })

    it('plafonne le délai à 15 minutes', async () => {
      await valkey.client.set(`jalon:rl:fail:${hashToken('camille')}`, '60')
      await limits.recordFailure('camille')
      const [lock] = await valkey.client.keys('jalon:rl:lock:*')

      expect(await valkey.client.pttl(lock!)).toBeLessThanOrEqual(15 * 60 * 1000)
      expect(await valkey.client.pttl(lock!)).toBeGreaterThan(14 * 60 * 1000)
    })

    it("n'est levé que par resetFailures, qui efface aussi le compte d'échecs", async () => {
      await limits.recordFailure('camille')
      await limits.recordFailure('camille')

      await limits.resetFailures('camille')

      expect(await limits.isLocked('camille')).toBe(false)
      expect(await valkey.client.keys('jalon:rl:fail:*')).toEqual([])
      await limits.recordFailure('camille')
      expect(
        await valkey.client.pttl((await valkey.client.keys('jalon:rl:lock:*'))[0]!),
      ).toBeLessThanOrEqual(2000)
    })

    it('est propre à chaque compte', async () => {
      await limits.recordFailure('camille')

      expect(await limits.isLocked('camille')).toBe(true)
      expect(await limits.isLocked('autre')).toBe(false)
    })
  })

  describe('panne de Valkey', () => {
    it('refuse en 503 au lieu de laisser passer, pour chaque opération', async () => {
      vi.spyOn(valkey.client, 'multi').mockImplementation(() => {
        throw new Error('Valkey indisponible')
      })
      vi.spyOn(valkey.client, 'exists').mockRejectedValue(new Error('Valkey indisponible'))
      vi.spyOn(valkey.client, 'incr').mockRejectedValue(new Error('Valkey indisponible'))
      vi.spyOn(valkey.client, 'del').mockRejectedValue(new Error('Valkey indisponible'))

      const operations = [
        limits.allow('test', 'sujet', 5, 60_000),
        limits.isLocked('camille'),
        limits.recordFailure('camille'),
        limits.resetFailures('camille'),
      ]
      const results = await Promise.allSettled(operations)

      for (const result of results) {
        expect(result.status).toBe('rejected')
        expect((result as PromiseRejectedResult).reason).toMatchObject({ status: 503 })
      }
    })
  })
})
