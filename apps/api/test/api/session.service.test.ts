import { Test } from '@nestjs/testing'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { ConfigModule } from '../../src/config/config.module.js'
import { hashToken } from '../../src/crypto/token.js'
import { SESSION_ABSOLUTE_MS, SESSION_IDLE_MS } from '../../src/session/session.constants.js'
import { SessionService } from '../../src/session/session.service.js'
import type { CreateSessionInput } from '../../src/session/session.types.js'
import { ValkeyModule } from '../../src/valkey/valkey.module.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'
import { flushTestValkey } from '../support/valkey-test.js'

const input: CreateSessionInput = {
  userId: 'user-1',
  ip: '203.0.113.7',
  userAgent: 'vitest',
  method: 'local',
}

describe('SessionService', () => {
  let sessions: SessionService
  let valkey: ValkeyService
  let close: () => Promise<void>

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, ValkeyModule],
      providers: [SessionService],
    }).compile()
    await moduleRef.init()
    sessions = moduleRef.get(SessionService)
    valkey = moduleRef.get(ValkeyService)
    close = () => moduleRef.close()
  })

  afterEach(async () => {
    await flushTestValkey(valkey.client)
  })

  afterAll(async () => {
    await close()
  })

  it('crée un identifiant de 256 bits en base64url, différent à chaque appel', async () => {
    const first = await sessions.create(input)
    const second = await sessions.create(input)

    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(Buffer.from(first, 'base64url')).toHaveLength(32)
    expect(second).not.toBe(first)
  })

  it('relit les données de la session', async () => {
    const now = Date.now()
    const id = await sessions.create(input, now)

    expect(await sessions.read(id, now)).toEqual({
      ...input,
      id,
      createdAt: now,
      lastSeenAt: now,
    })
  })

  it('pose un TTL de Valkey égal à la durée d inactivité', async () => {
    const id = await sessions.create(input)
    const ttl = await valkey.client.ttl(`jalon:session:${hashToken(id)}`)

    expect(ttl).toBeGreaterThan(SESSION_IDLE_MS / 1000 - 5)
    expect(ttl).toBeLessThanOrEqual(SESSION_IDLE_MS / 1000)
  })

  it("expire après l'inactivité et détruit la clé", async () => {
    const now = Date.now()
    const id = await sessions.create(input, now)

    expect(await sessions.read(id, now + SESSION_IDLE_MS - 1000)).not.toBeNull()
    expect(await sessions.read(id, now + SESSION_IDLE_MS + 1000)).toBeNull()
    expect(await valkey.client.exists(`jalon:session:${hashToken(id)}`)).toBe(0)
  })

  it("repousse l'inactivité à chaque activité", async () => {
    const start = Date.now()
    const id = await sessions.create(input, start)
    const later = start + SESSION_IDLE_MS - 1000
    const session = await sessions.read(id, later)
    await sessions.touch(session!, later)

    expect(await sessions.read(id, later + SESSION_IDLE_MS - 1000)).not.toBeNull()
  })

  it('expire à la durée absolue malgré l activité, et limite le TTL au temps restant', async () => {
    const start = Date.now()
    const id = await sessions.create(input, start)
    let now = start
    while (now + SESSION_IDLE_MS < start + SESSION_ABSOLUTE_MS) {
      now += SESSION_IDLE_MS - 60_000
      const session = await sessions.read(id, now)
      expect(session).not.toBeNull()
      await sessions.touch(session!, now)
    }
    const ttl = await valkey.client.ttl(`jalon:session:${hashToken(id)}`)

    expect(ttl).toBeLessThanOrEqual(Math.ceil((start + SESSION_ABSOLUTE_MS - now) / 1000))
    expect(await sessions.read(id, start + SESSION_ABSOLUTE_MS + 1000)).toBeNull()
  })

  it("ne ressuscite pas une session détruite lors d'un touch", async () => {
    const id = await sessions.create(input)
    const session = await sessions.read(id)
    await sessions.destroy(id)
    await sessions.touch(session!)

    expect(await sessions.read(id)).toBeNull()
  })

  it("n'écrit jamais l'identifiant en clair, ni dans une clé ni dans l'index", async () => {
    const id = await sessions.create(input)
    const keys = await valkey.client.keys('*')
    const index = await valkey.client.smembers('jalon:user-sessions:user-1')

    expect(keys.join('\n')).not.toContain(id)
    expect(keys).toContain(`jalon:session:${hashToken(id)}`)
    expect(index).toEqual([hashToken(id)])
    expect(index.join('')).not.toContain(id)
  })

  it('détruit une session et la retire de l index', async () => {
    const id = await sessions.create(input)
    await sessions.destroy(id)

    expect(await sessions.read(id)).toBeNull()
    expect(await valkey.client.smembers('jalon:user-sessions:user-1')).toEqual([])
  })

  it('détruit toutes les sessions d un utilisateur et seulement les siennes', async () => {
    const first = await sessions.create(input)
    const second = await sessions.create(input)
    const other = await sessions.create({ ...input, userId: 'user-2' })

    expect(await sessions.destroyAll('user-1')).toBe(2)
    expect(await sessions.read(first)).toBeNull()
    expect(await sessions.read(second)).toBeNull()
    expect(await sessions.read(other)).not.toBeNull()
  })

  it('liste les sessions vivantes et nettoie l index', async () => {
    const live = await sessions.create(input)
    const dead = await sessions.create(input)
    await valkey.client.del(`jalon:session:${hashToken(dead)}`)

    const list = await sessions.list('user-1')

    expect(list.map((session) => session.ref)).toEqual([hashToken(live)])
    expect(await valkey.client.smembers('jalon:user-sessions:user-1')).toEqual([hashToken(live)])
  })

  it.each(['', 'court', '../../etc', `${'a'.repeat(42)}*`])(
    'traite %j comme absent sans interroger Valkey',
    async (id) => {
      expect(await sessions.read(id)).toBeNull()
    },
  )

  it('traite un contenu illisible comme une session absente', async () => {
    const id = await sessions.create(input)
    await valkey.client.set(`jalon:session:${hashToken(id)}`, '{pas du json')

    expect(await sessions.read(id)).toBeNull()
  })
})
