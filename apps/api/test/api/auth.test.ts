import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { AppModule } from '../../src/app.module.js'
import { configureApp } from '../../src/app.setup.js'
import { PrismaService } from '../../src/database/prisma.service.js'
import { SESSION_IDLE_MS } from '../../src/session/session.constants.js'
import { SessionService } from '../../src/session/session.service.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'
import { grantInstanceAdmin } from '../support/authz.js'
import { TEST_APP_ORIGIN } from '../support/test-env.js'
import { flushTestValkey } from '../support/valkey-test.js'

const EMAIL = 'auth-test@example.test'

describe('routes /api/auth', () => {
  let app: INestApplication
  let prisma: PrismaService
  let sessions: SessionService
  let valkey: ValkeyService
  let userId: string

  const server = (): ReturnType<INestApplication['getHttpServer']> => app.getHttpServer()
  const cookie = (id: string): string => `jalon_sid=${id}`
  const login = (): Promise<string> =>
    sessions.create({ userId, ip: null, userAgent: null, method: 'local' })

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    configureApp(app)
    await app.init()
    prisma = app.get(PrismaService)
    sessions = app.get(SessionService)
    valkey = app.get(ValkeyService)
  })

  afterAll(async () => {
    await app.close()
  })

  afterEach(async () => {
    await prisma.user.deleteMany({ where: { email: EMAIL } })
    await flushTestValkey(valkey.client)
  })

  const createUser = async (
    status: 'active' | 'deactivated' | 'invited' = 'active',
  ): Promise<void> => {
    const user = await prisma.user.create({
      data: { email: EMAIL, displayName: 'Camille Test', status },
    })
    await grantInstanceAdmin(prisma, user.id)
    userId = user.id
  }

  describe('GET /me', () => {
    it('répond 401 sans cookie, avec un cookie mal formé et avec un identifiant inconnu', async () => {
      await createUser()

      const results = await Promise.all([
        request(server()).get('/api/auth/me'),
        request(server()).get('/api/auth/me').set('Cookie', 'jalon_sid=abc'),
        request(server())
          .get('/api/auth/me')
          .set('Cookie', cookie('z'.repeat(43))),
      ])

      expect(results.map((response) => response.status)).toEqual([401, 401, 401])
    })

    it('répond 200 avec le profil, sans identifiant de session', async () => {
      await createUser()
      const id = await login()

      const response = await request(server()).get('/api/auth/me').set('Cookie', cookie(id))

      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        id: userId,
        email: EMAIL,
        displayName: 'Camille Test',
        isInstanceAdmin: true,
        signInMethod: 'local',
        avatarColor: null,
        avatar: { kind: 'initials' },
        preferences: {
          timeZone: null,
          dateFormat: null,
          theme: null,
          startPage: 'home',
          projectEntryTab: 'project',
          fontScale: null,
          density: null,
          shortcutsEnabled: null,
          language: 'fr',
        },
        instancePermissions: [
          'instance.audit.read',
          'instance.groups.manage',
          'instance.integrations.manage',
          'instance.projects.administer',
          'instance.projects.create',
          'instance.roles.manage',
          'instance.service_accounts.manage',
          'instance.settings.manage',
          'instance.spaces.create',
          'instance.users.manage',
        ],
      })
      expect(response.text).not.toContain(id)
    })

    it('répond 401 pour un compte désactivé ou pas encore actif', async () => {
      await createUser('deactivated')
      const id = await login()
      const deactivated = await request(server()).get('/api/auth/me').set('Cookie', cookie(id))
      await prisma.user.update({ where: { id: userId }, data: { status: 'invited' } })
      const invited = await request(server()).get('/api/auth/me').set('Cookie', cookie(id))

      expect([deactivated.status, invited.status]).toEqual([401, 401])
    })

    it("répond 401 quand le compte n'existe plus", async () => {
      await createUser()
      const id = await login()
      await prisma.user.delete({ where: { id: userId } })

      const response = await request(server()).get('/api/auth/me').set('Cookie', cookie(id))

      expect(response.status).toBe(401)
    })

    it('répond 401 pour une session inactive depuis plus de 2 heures', async () => {
      await createUser()
      const id = await sessions.create(
        { userId, ip: null, userAgent: null, method: 'local' },
        Date.now() - SESSION_IDLE_MS - 60_000,
      )

      const response = await request(server()).get('/api/auth/me').set('Cookie', cookie(id))

      expect(response.status).toBe(401)
    })

    it('répond 401 et non 500 quand Valkey est en panne', async () => {
      await createUser()
      const id = await login()
      const original = sessions.read.bind(sessions)
      sessions.read = (): Promise<never> => Promise.reject(new Error('Valkey indisponible'))

      try {
        const response = await request(server()).get('/api/auth/me').set('Cookie', cookie(id))

        expect(response.status).toBe(401)
        expect(response.body).toEqual({ statusCode: 401, message: 'Authentification requise.' })
      } finally {
        sessions.read = original
      }
    })
  })

  describe('POST /logout', () => {
    const logout = (id: string): request.Test =>
      request(server())
        .post('/api/auth/logout')
        .set('Cookie', cookie(id))
        .set('X-Jalon-CSRF', '1')
        .set('Origin', TEST_APP_ORIGIN)

    it('refuse en 403 sans en-tête CSRF, même anonyme, et laisse la session intacte', async () => {
      await createUser()
      const id = await login()

      const anonymous = await request(server()).post('/api/auth/logout')
      const withoutHeader = await request(server())
        .post('/api/auth/logout')
        .set('Cookie', cookie(id))
        .set('Origin', TEST_APP_ORIGIN)

      expect([anonymous.status, withoutHeader.status]).toEqual([403, 403])
      expect(await sessions.read(id)).not.toBeNull()
    })

    it('refuse en 403 une origine fausse ou absente', async () => {
      await createUser()
      const id = await login()
      const base = (): request.Test =>
        request(server())
          .post('/api/auth/logout')
          .set('Cookie', cookie(id))
          .set('X-Jalon-CSRF', '1')

      const wrong = await base().set('Origin', 'http://evil.example')
      const missing = await base()

      expect([wrong.status, missing.status]).toEqual([403, 403])
    })

    it('répond 401 sans session', async () => {
      const response = await request(server())
        .post('/api/auth/logout')
        .set('X-Jalon-CSRF', '1')
        .set('Origin', TEST_APP_ORIGIN)

      expect(response.status).toBe(401)
    })

    it('détruit la session, efface le cookie et écrit un événement d audit', async () => {
      await createUser()
      const id = await login()

      const response = await logout(id)

      expect(response.status).toBe(204)
      const cleared = String(response.headers['set-cookie'])
      expect(cleared).toMatch(/^jalon_sid=;/)
      expect(cleared).toMatch(/Path=\//)
      expect(cleared).toMatch(/HttpOnly/)
      expect(cleared).toMatch(/SameSite=Lax/)
      expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/)
      expect(await sessions.read(id)).toBeNull()
      const after = await request(server()).get('/api/auth/me').set('Cookie', cookie(id))
      expect(after.status).toBe(401)

      const events = await prisma.auditEvent.findMany({ where: { actorId: userId } })
      expect(events).toHaveLength(1)
      expect(events[0]).toMatchObject({
        action: 'auth.logout',
        targetType: 'user',
        targetId: userId,
      })
      expect(JSON.stringify(events)).not.toContain(id)
    })
  })
})
