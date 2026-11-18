import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { MarkedFixtureController, V1FixtureController } from '../../support/route-fixtures.js'
import { createSecuredApp } from '../../support/secured-app.js'
import { INSTANCE_ADMIN_GRANT, SecurityDoubles } from '../../support/security-doubles.js'
import { TEST_APP_ORIGIN } from '../../support/test-env.js'

const SESSION_ID = 'c'.repeat(43)

describe('garde CSRF et ordre des gardes', () => {
  let app: INestApplication

  beforeAll(async () => {
    const doubles = new SecurityDoubles()
    doubles.addUser({ id: 'admin', isInstanceAdmin: true })
    doubles.addGrant('admin', INSTANCE_ADMIN_GRANT)
    doubles.addUser({ id: 'member' })
    doubles.addSession('admin', SESSION_ID)
    doubles.addSession('member', 'd'.repeat(43))
    app = await createSecuredApp([MarkedFixtureController, V1FixtureController], doubles)
    await app.init()
  })

  afterAll(async () => {
    await app.close()
  })

  const post = (path: string): request.Test => request(app.getHttpServer()).post(path)

  it("refuse en 403 un POST sans l'en-tête, avant même la session", async () => {
    const response = await post('/api/fixture/authenticated-write').set('Origin', TEST_APP_ORIGIN)

    expect(response.status).toBe(403)
  })

  it("n'exempte du CSRF que l'API publique : un jeton refusé y répond 401, une session y est ignorée", async () => {
    const api = await post('/api/v1/fixture/write')
    const withCookie = await post('/api/v1/fixture/write').set('Cookie', `jalon_sid=${SESSION_ID}`)
    const elsewhere = await post('/api/fixture/authenticated-write').set(
      'Cookie',
      `jalon_sid=${SESSION_ID}`,
    )

    expect([api.status, withCookie.status, elsewhere.status]).toEqual([401, 401, 403])
  })

  it('refuse en 403 une origine différente ou absente', async () => {
    const wrong = await post('/api/fixture/authenticated-write')
      .set('X-Jalon-CSRF', '1')
      .set('Origin', 'http://evil.example')
    const lookalike = await post('/api/fixture/authenticated-write')
      .set('X-Jalon-CSRF', '1')
      .set('Origin', `${TEST_APP_ORIGIN}.evil.example`)
    const missing = await post('/api/fixture/authenticated-write').set('X-Jalon-CSRF', '1')

    expect([wrong.status, lookalike.status, missing.status]).toEqual([403, 403, 403])
  })

  it("refuse en 403 un en-tête qui n'est pas exactement 1", async () => {
    const response = await post('/api/fixture/authenticated-write')
      .set('X-Jalon-CSRF', 'true')
      .set('Origin', TEST_APP_ORIGIN)

    expect(response.status).toBe(403)
  })

  it('ne dispense pas une route @Public de la vérification', async () => {
    const response = await post('/api/fixture/public-write')

    expect(response.status).toBe(403)
  })

  it('laisse GET et HEAD sans en-tête ni origine', async () => {
    const server = app.getHttpServer()
    const get = await request(server).get('/api/fixture/public')
    const head = await request(server).head('/api/fixture/public')

    expect([get.status, head.status]).toEqual([200, 200])
  })

  it("passe au contrôle de session quand l'en-tête et l'origine sont corrects", async () => {
    const response = await post('/api/fixture/authenticated-write')
      .set('X-Jalon-CSRF', '1')
      .set('Origin', TEST_APP_ORIGIN)

    expect(response.status).toBe(401)
    const open = await post('/api/fixture/public-write')
      .set('X-Jalon-CSRF', '1')
      .set('Origin', TEST_APP_ORIGIN)
    expect(open.status).toBe(201)
  })

  it('accorde @RequirePermission("instance.*") à un administrateur seulement', async () => {
    const send = (id: string): request.Test =>
      post('/api/fixture/instance-permission')
        .set('X-Jalon-CSRF', '1')
        .set('Origin', TEST_APP_ORIGIN)
        .set('Cookie', `jalon_sid=${id}`)
    const admin = await send(SESSION_ID)
    const member = await send('d'.repeat(43))

    expect([admin.status, member.status]).toEqual([201, 403])
  })

  it("répond 404 pour une clé de projet que l'administrateur d'instance ne tient pas", async () => {
    const response = await post('/api/fixture/permission/00000000-0000-7000-8000-0000000000aa')
      .set('X-Jalon-CSRF', '1')
      .set('Origin', TEST_APP_ORIGIN)
      .set('Cookie', `jalon_sid=${SESSION_ID}`)

    expect(response.status).toBe(404)
  })
})
