import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type { NextFunction, Request, Response } from 'express'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AppModule } from '../../src/app.module.js'
import { configureApp } from '../../src/app.setup.js'
import { RouteAuditService } from '../../src/security/route-audit.service.js'
import type { RouteManifestEntry } from '../../src/security/route-audit.service.js'
import { TEST_APP_ORIGIN } from '../support/test-env.js'

const spoofSocketAddress = (req: Request, _res: Response, next: NextFunction): void => {
  const remote = req.headers['x-test-remote']
  if (typeof remote === 'string') {
    Object.defineProperty(req.socket, 'remoteAddress', { value: remote, configurable: true })
  }
  next()
}

const send = (app: INestApplication, entry: RouteManifestEntry): request.Test => {
  const path = entry.path.replace(/:[^/]+/g, '1')
  const server = app.getHttpServer()

  const call = request(server)[entry.method.toLowerCase() as 'get'](path)

  // Les requêtes qui modifient l'état portent les en-têtes CSRF : le refus attendu vient de la session.
  return call.set('X-Jalon-CSRF', '1').set('Origin', TEST_APP_ORIGIN)
}

describe('manifeste des routes réelles', () => {
  let app: INestApplication
  let manifest: readonly RouteManifestEntry[]

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    configureApp(app)
    app.use(spoofSocketAddress)
    await app.init()
    manifest = app.get(RouteAuditService).manifest()
  })

  afterAll(async () => {
    await app.close()
  })

  it('contient /healthz, marquée @Internal', () => {
    const health = manifest.find((entry) => entry.path === '/healthz')

    expect(health?.method).toBe('GET')
    expect(health?.marker?.kind).toBe('internal')
  })

  it('refuse en 401 toute requête anonyme sur chaque route non ouverte', async () => {
    const guarded = manifest.filter((entry) => entry.marker?.kind !== 'public')
    expect(guarded.length).toBeGreaterThan(0)

    for (const entry of guarded) {
      // Une adresse non locale : @Internal exige la boucle locale, les autres exigent une session.
      const response = await send(app, entry).set('x-test-remote', '10.0.0.5')
      expect(response.status, `${entry.method} ${entry.path}`).toBe(401)
    }
  })

  it("répond 404 neutre sur un chemin inconnu et n'annonce pas le framework", async () => {
    const response = await request(app.getHttpServer()).get('/api/anything')

    expect(response.status).toBe(404)
    expect(response.body).toEqual({ statusCode: 404, message: 'Introuvable.' })
    expect(response.headers['x-powered-by']).toBeUndefined()
  })
})
