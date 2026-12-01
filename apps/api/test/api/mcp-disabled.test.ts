import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AppModule } from '../../src/app.module.js'
import { configureApp } from '../../src/app.setup.js'
import { generateApiToken } from '../../src/service-accounts/tokens/api-token.format.js'
import { MCP_PATH } from '../support/mcp.js'
import { TEST_APP_ORIGIN } from '../support/test-env.js'

describe('MCP_ENABLED=false', () => {
  let app: INestApplication

  beforeAll(async () => {
    process.env['MCP_ENABLED'] = 'false'
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    configureApp(app)
    await app.init()
  })

  afterAll(async () => {
    delete process.env['MCP_ENABLED']
    await app.close()
  })

  it('répond 404 à tout le monde, quelle que soit la méthode, le jeton ou l origine', async () => {
    const server = app.getHttpServer()
    const body = { jsonrpc: '2.0', id: 1, method: 'tools/list' }
    const responses = [
      await request(server).post(MCP_PATH).send(body),
      await request(server)
        .post(MCP_PATH)
        .set('Authorization', `Bearer ${generateApiToken()}`)
        .send(body),
      await request(server).post(MCP_PATH).set('Origin', TEST_APP_ORIGIN).send(body),
      await request(server).post(MCP_PATH).set('Origin', 'https://evil.example.com').send(body),
      await request(server).get(MCP_PATH),
      await request(server).delete(MCP_PATH),
    ]

    expect(responses.map((response) => response.status)).toEqual([404, 404, 404, 404, 404, 404])
    expect(responses[0]?.body).toEqual({
      error: { status: 404, reason: 'not_found', message: 'The resource was not found.' },
    })
    expect(responses[0]?.headers['www-authenticate']).toBeUndefined()
  })

  it('laisse /api/v1 répondre comme avant', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/projects')

    expect(response.status).toBe(401)
  })
})
