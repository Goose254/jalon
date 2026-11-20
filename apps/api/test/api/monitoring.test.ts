import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { AppModule } from '../../src/app.module.js'
import { configureApp } from '../../src/app.setup.js'
import { MonitoringProbes } from '../../src/monitoring/monitoring-probes.service.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'
import { flushTestValkey } from '../support/valkey-test.js'

const TOKEN = 'monitoring-token-0123456789abcdef0123456789abcdef'
const PATH = '/api/monitoring/health'
const CHECKS = ['database', 'mail', 'migrations', 'queues', 'storage', 'valkey']

const start = async (token: string | undefined): Promise<INestApplication> => {
  if (token === undefined) {
    delete process.env['MONITORING_TOKEN']
  } else {
    process.env['MONITORING_TOKEN'] = token
  }
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
  const app = moduleRef.createNestApplication()
  configureApp(app)
  await app.init()

  return app
}

describe('GET /api/monitoring/health sans jeton configuré', () => {
  let app: INestApplication

  beforeAll(async () => {
    app = await start(undefined)
  })

  afterAll(async () => {
    await app.close()
  })

  it('répond 404 à tout le monde, avec ou sans jeton', async () => {
    const anonymous = await request(app.getHttpServer()).get(PATH)
    const bearer = await request(app.getHttpServer())
      .get(PATH)
      .set('Authorization', `Bearer ${TOKEN}`)

    expect([anonymous.status, bearer.status]).toEqual([404, 404])
  })
})

describe('GET /api/monitoring/health', () => {
  let app: INestApplication
  const get = (token?: string) => {
    const call = request(app.getHttpServer()).get(PATH)

    return token === undefined ? call : call.set('Authorization', `Bearer ${token}`)
  }

  beforeAll(async () => {
    app = await start(TOKEN)
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await flushTestValkey(app.get(ValkeyService).client)
  })

  afterAll(async () => {
    delete process.env['MONITORING_TOKEN']
    await app.close()
  })

  it('refuse une requête sans jeton, avec un mauvais jeton ou avec un autre schéma', async () => {
    const none = await get()
    const wrong = await get(`${TOKEN}x`)
    const short = await get(TOKEN.slice(0, -1))
    const basic = await request(app.getHttpServer())
      .get(PATH)
      .set('Authorization', `Basic ${TOKEN}`)

    expect([none.status, wrong.status, short.status, basic.status]).toEqual([401, 401, 401, 401])
    expect(JSON.stringify(wrong.body)).not.toContain(TOKEN)
  })

  it('répond 200 avec le jeton, et seulement des états', async () => {
    const response = await get(TOKEN)

    expect(response.status).toBe(200)
    expect(Object.keys(response.body as object).sort()).toEqual(['checks', 'status'])
    expect(Object.keys((response.body as { checks: object }).checks).sort()).toEqual(CHECKS)
    for (const state of Object.values((response.body as { checks: object }).checks)) {
      expect(['ok', 'warn', 'fail']).toContain(state)
    }
    expect(response.body).toMatchObject({
      checks: { database: 'ok', valkey: 'ok', migrations: 'ok', storage: 'ok' },
    })
    // Les tests n'ont pas de serveur SMTP : l'absence est un avertissement, pas une panne.
    expect(response.body).toMatchObject({ status: 'degraded', checks: { mail: 'warn' } })
    expect(response.headers['cache-control']).toBe('no-store')
    expect(JSON.stringify(response.body)).not.toContain(TOKEN)
  })

  it.each([
    ['database', 'database'],
    ['valkey', 'valkeyCheck'],
    ['migrations', 'migrations'],
  ] as const)(
    'répond 503 « down » quand %s est en panne, les autres états restent',
    async (name, method) => {
      vi.spyOn(MonitoringProbes.prototype, method).mockRejectedValue(
        new Error('hôte db.interne:5432 refusé'),
      )

      const response = await get(TOKEN)

      expect(response.status).toBe(503)
      expect(response.body).toMatchObject({ status: 'down', checks: { [name]: 'fail' } })
      expect(Object.keys((response.body as { checks: object }).checks).sort()).toEqual(CHECKS)
      expect(JSON.stringify(response.body)).not.toContain('db.interne')
    },
  )

  it.each(['mail', 'storage', 'queues'] as const)(
    'répond 200 « degraded » quand %s échoue',
    async (name) => {
      vi.spyOn(MonitoringProbes.prototype, name).mockRejectedValue(new Error('panne'))

      const response = await get(TOKEN)

      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ status: 'degraded', checks: { [name]: 'fail' } })
    },
  )

  it('une dépendance qui ne répond pas devient fail dans le délai, sans requête pendante', async () => {
    vi.spyOn(MonitoringProbes.prototype, 'database').mockReturnValue(new Promise(() => undefined))
    const started = performance.now()

    const response = await get(TOKEN)

    expect(response.status).toBe(503)
    expect(response.body).toMatchObject({ status: 'down', checks: { database: 'fail' } })
    expect(performance.now() - started).toBeLessThan(3500)
  }, 10_000)

  it('limite le débit par adresse', async () => {
    const statuses: number[] = []
    for (let attempt = 0; attempt < 61; attempt += 1) {
      statuses.push((await get(`${TOKEN}x`)).status)
    }

    expect(statuses.slice(0, 60).every((status) => status === 401)).toBe(true)
    expect(statuses[60]).toBe(429)
    // Une fois la limite atteinte, même le bon jeton est refusé.
    expect((await get(TOKEN)).status).toBe(429)
  })
})
