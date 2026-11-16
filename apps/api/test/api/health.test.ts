import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AppModule } from '../../src/app.module.js'
import { configureApp } from '../../src/app.setup.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'

describe('GET /healthz', () => {
  let app: INestApplication

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    configureApp(app)
    await app.init()
  })

  afterAll(async () => {
    await app.close()
  })

  it('répond 200 quand la base et Valkey sont joignables', async () => {
    const response = await request(app.getHttpServer()).get('/healthz')

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ status: 'ok', database: 'up', valkey: 'up' })
  })

  it('répond 503 en nommant la dépendance en panne', async () => {
    const valkey = app.get(ValkeyService)
    const original = valkey.ping.bind(valkey)
    valkey.ping = (): Promise<void> => Promise.reject(new Error('indisponible'))

    try {
      const response = await request(app.getHttpServer()).get('/healthz')

      expect(response.status).toBe(503)
      expect(response.body).toEqual({ status: 'degraded', database: 'up', valkey: 'down' })
    } finally {
      valkey.ping = original
    }
  })

  it('ne sert pas /healthz sous le préfixe /api', async () => {
    const response = await request(app.getHttpServer()).get('/api/healthz')

    expect(response.status).toBe(404)
  })
})
