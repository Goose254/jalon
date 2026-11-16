import { Test } from '@nestjs/testing'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { ConfigModule } from '../../src/config/config.module.js'
import { hashToken } from '../../src/crypto/token.js'
import { PENDING_ENROLLMENT_MS, PENDING_LOGIN_MS } from '../../src/pending/pending.constants.js'
import { PendingService } from '../../src/pending/pending.service.js'
import { ValkeyModule } from '../../src/valkey/valkey.module.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'
import { flushTestValkey } from '../support/valkey-test.js'

describe('PendingService', () => {
  let pending: PendingService
  let valkey: ValkeyService
  let close: () => Promise<void>

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, ValkeyModule],
      providers: [PendingService],
    }).compile()
    await moduleRef.init()
    pending = moduleRef.get(PendingService)
    valkey = moduleRef.get(ValkeyService)
    close = () => moduleRef.close()
  })

  afterEach(async () => {
    await flushTestValkey(valkey.client)
  })

  afterAll(async () => {
    await close()
  })

  it("crée un état sous l'empreinte de l'identifiant, sans l'écrire en clair", async () => {
    const id = await pending.create({ stage: 'login', userId: 'u1' })
    const keys = await valkey.client.keys('*')

    expect(id).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(keys).toEqual([`jalon:pending:${hashToken(id)}`])
    expect(keys.join('')).not.toContain(id)
    expect(await valkey.client.get(keys[0]!)).not.toContain(id)
  })

  it("donne 5 minutes à l'étape de connexion et 15 à l'enrôlement", async () => {
    const login = await pending.create({ stage: 'login', userId: 'u1' })
    const enrollment = await pending.create({
      stage: 'enrollment',
      userId: 'u1',
      invitationId: 'i1',
    })
    const ttl = (id: string): Promise<number> =>
      valkey.client.pttl(`jalon:pending:${hashToken(id)}`)

    expect(await ttl(login)).toBeLessThanOrEqual(PENDING_LOGIN_MS)
    expect(await ttl(login)).toBeGreaterThan(PENDING_LOGIN_MS - 2000)
    expect(await ttl(enrollment)).toBeLessThanOrEqual(PENDING_ENROLLMENT_MS)
    expect(await ttl(enrollment)).toBeGreaterThan(PENDING_ENROLLMENT_MS - 2000)
  })

  it("ne lit l'état qu'à l'étape demandée", async () => {
    const id = await pending.create({ stage: 'login', userId: 'u1' })

    expect(await pending.read(id, 'login')).toMatchObject({ stage: 'login', userId: 'u1' })
    expect(await pending.read(id, 'enrollment')).toBeNull()
  })

  it("expire à l'échéance de l'étape même si la clé existe encore", async () => {
    const now = Date.now()
    const id = await pending.create({ stage: 'login', userId: 'u1' }, now)

    expect(await pending.read(id, 'login', now + PENDING_LOGIN_MS - 1000)).not.toBeNull()
    expect(await pending.read(id, 'login', now + PENDING_LOGIN_MS + 1000)).toBeNull()
  })

  it("met à jour la progression sans prolonger l'échéance, et ne ressuscite pas un état détruit", async () => {
    const id = await pending.create({ stage: 'enrollment', userId: 'u1', invitationId: 'i1' })
    const key = `jalon:pending:${hashToken(id)}`
    const before = await valkey.client.pttl(key)
    const data = (await pending.read(id, 'enrollment'))!

    await pending.update(id, { ...data, totpConfirmed: true })

    expect((await pending.read(id, 'enrollment'))?.totpConfirmed).toBe(true)
    expect(await valkey.client.pttl(key)).toBeLessThanOrEqual(before)
    await pending.destroy(id)
    await pending.update(id, { ...data, totpConfirmed: true })
    expect(await pending.read(id, 'enrollment')).toBeNull()
  })

  it.each(['', 'court', '../../etc', `${'a'.repeat(42)}*`])(
    'traite %j comme absent',
    async (id) => {
      expect(await pending.read(id, 'login')).toBeNull()
    },
  )

  it('traite un contenu illisible comme absent', async () => {
    const id = await pending.create({ stage: 'login', userId: 'u1' })
    await valkey.client.set(`jalon:pending:${hashToken(id)}`, '{pas du json')

    expect(await pending.read(id, 'login')).toBeNull()
  })
})
