import type { INestApplication } from '@nestjs/common'
import type { NextFunction, Request, Response } from 'express'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { MarkedFixtureController } from '../../support/route-fixtures.js'
import { createSecuredApp } from '../../support/secured-app.js'
import { TEST_APP_ORIGIN } from '../../support/test-env.js'

/** Remplace l'adresse de la socket quand le test envoie l'en-tête `x-test-remote`. */
const spoofSocketAddress = (req: Request, _res: Response, next: NextFunction): void => {
  const remote = req.headers['x-test-remote']
  if (typeof remote === 'string') {
    Object.defineProperty(req.socket, 'remoteAddress', { value: remote, configurable: true })
  }
  next()
}

describe('routes fermées par défaut', () => {
  let app: INestApplication

  beforeAll(async () => {
    app = await createSecuredApp([MarkedFixtureController])
    app.use(spoofSocketAddress)
    await app.init()
  })

  afterAll(async () => {
    await app.close()
  })

  it('laisse passer une route @Public sans session', async () => {
    const response = await request(app.getHttpServer()).get('/api/fixture/public')

    expect(response.status).toBe(200)
  })

  it('répond 401 sans session sur @Authenticated et @RequirePermission', async () => {
    const server = app.getHttpServer()
    const authenticated = await request(server).get('/api/fixture/authenticated')
    const permission = await request(server)
      .post('/api/fixture/permission/00000000-0000-7000-8000-0000000000aa')
      .set('X-Jalon-CSRF', '1')
      .set('Origin', TEST_APP_ORIGIN)

    expect(authenticated.status).toBe(401)
    expect(permission.status).toBe(401)
  })

  it('refuse avec un corps neutre, sans trace ni nom de framework', async () => {
    const response = await request(app.getHttpServer()).get('/api/fixture/authenticated')

    expect(response.body).toEqual({ statusCode: 401, message: 'Authentification requise.' })
    expect(response.text).not.toMatch(/nest|express|stack|at /i)
  })

  it('répond 404 neutre sur un chemin inconnu', async () => {
    const response = await request(app.getHttpServer()).get('/api/anything')

    expect(response.status).toBe(404)
    expect(response.body).toEqual({ statusCode: 404, message: 'Introuvable.' })
  })

  it('répond 404 neutre aussi hors du préfixe /api', async () => {
    const response = await request(app.getHttpServer()).get('/nope')

    expect(response.status).toBe(404)
    expect(response.body).toEqual({ statusCode: 404, message: 'Introuvable.' })
  })

  it("n'annonce pas le framework et pose les en-têtes de sécurité", async () => {
    const response = await request(app.getHttpServer()).get('/api/fixture/public')

    expect(response.headers['x-powered-by']).toBeUndefined()
    expect(response.headers['x-content-type-options']).toBe('nosniff')
  })

  it('sert @Internal depuis la boucle locale, en IPv4 comme en IPv6', async () => {
    const server = app.getHttpServer()

    for (const remote of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) {
      const response = await request(server)
        .get('/api/fixture/internal')
        .set('x-test-remote', remote)
      expect(response.status, remote).toBe(200)
    }
  })

  it('refuse @Internal depuis une autre adresse, même avec des en-têtes de relais en boucle locale', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/fixture/internal')
      .set('x-test-remote', '10.0.0.5')
      .set('x-forwarded-for', '127.0.0.1')
      .set('x-real-ip', '127.0.0.1')
      .set('forwarded', 'for=127.0.0.1')

    expect(response.status).toBe(401)
  })

  it('ignore X-Forwarded-For quand la socket est locale', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/fixture/internal')
      .set('x-forwarded-for', '203.0.113.9')

    expect(response.status).toBe(200)
  })

  it("refuse @Internal quand l'adresse de la socket est inconnue", async () => {
    const response = await request(app.getHttpServer())
      .get('/api/fixture/internal')
      .set('x-test-remote', 'pas-une-adresse')

    expect(response.status).toBe(401)
  })

  it('ne fait confiance à aucun relais', () => {
    const express = app.getHttpAdapter().getInstance() as { get: (name: string) => unknown }

    expect(express.get('trust proxy')).toBe(false)
  })
})
