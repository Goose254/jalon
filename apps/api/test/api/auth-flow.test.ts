import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import {
  captureLogs,
  cookiePair,
  createAccountsApp,
  csrfPost,
  PASSWORD,
  setCookieLine,
  tokenOfLink,
  totpCode,
} from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { flushTestValkey } from '../support/valkey-test.js'

const EMAIL = 'flow-admin@example.test'

/** Chemin complet : invitation, mot de passe, authentificateur, codes de secours, activation, déconnexion, reconnexion. */
describe("parcours complet d'un compte local", () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await context.prisma.user.deleteMany({ where: { email: EMAIL } })
    await flushTestValkey(context.valkey.client)
  })

  it("mène de l'invitation à la connexion par code de secours, sans rien divulguer", async () => {
    const server = context.server()
    const seen: string[] = []
    const note = (response: request.Response): request.Response => {
      seen.push(response.text)
      return response
    }
    const secrets = {
      token: '',
      secret: '',
      codes: [] as string[],
      totp: [] as string[],
      ids: [] as string[],
    }
    const logs = await captureLogs(async () => {
      // -- Invitation --
      const issued = await context.invitations.create({ email: EMAIL, grantsAdmin: true })
      secrets.token = tokenOfLink(issued.link)
      const read = await request(server).get(`/api/auth/invitations/${secrets.token}`)
      expect(read.status).toBe(200)
      expect(read.body).toEqual({ email: EMAIL, purpose: 'invite' })

      // -- Mot de passe : un état en attente, pas de session --
      const password = note(
        await csrfPost(server, `/api/auth/invitations/${secrets.token}/password`).send({
          password: PASSWORD,
        }),
      )
      expect(password.status).toBe(200)
      expect(password.body).toEqual({ stage: 'enrollment' })
      expect(cookiePair(password, 'jalon_sid')).toBeNull()
      const enrollmentCookie = cookiePair(password, 'jalon_pending')!
      expect(enrollmentCookie).not.toBeNull()
      const attributes = setCookieLine(password, 'jalon_pending')!
      expect(attributes).toMatch(/HttpOnly/)
      expect(attributes).toMatch(/SameSite=Lax/)
      expect(attributes).toMatch(/Path=\//)
      secrets.ids.push(enrollmentCookie.split('=')[1]!)
      expect(
        (await request(server).get('/api/auth/me').set('Cookie', enrollmentCookie)).status,
      ).toBe(401)

      // -- Authentificateur --
      const start = await csrfPost(server, '/api/auth/enrollment/totp/start', enrollmentCookie)
      expect(start.status).toBe(200)
      secrets.secret = start.body.secret
      expect(start.body.otpauthUri).toMatch(/^otpauth:\/\/totp\/Jalon:/)
      expect(start.body.otpauthUri).toContain(`secret=${secrets.secret}`)
      const firstCode = totpCode(secrets.secret)
      secrets.totp.push(firstCode)
      const confirm = await csrfPost(
        server,
        '/api/auth/enrollment/totp/confirm',
        enrollmentCookie,
      ).send({
        code: firstCode,
      })
      expect(confirm.status).toBe(200)
      secrets.codes = confirm.body.recoveryCodes
      expect(secrets.codes).toHaveLength(10)
      expect(new Set(secrets.codes).size).toBe(10)

      // -- Activation : la première session --
      const complete = await csrfPost(
        server,
        '/api/auth/enrollment/complete',
        enrollmentCookie,
      ).send({
        acknowledged: true,
      })
      note(complete)
      expect(complete.status).toBe(200)
      expect(complete.body).toMatchObject({ email: EMAIL, isInstanceAdmin: true })
      const session = cookiePair(complete, 'jalon_sid')!
      expect(session).not.toBeNull()
      expect(setCookieLine(complete, 'jalon_pending')).toMatch(
        /^jalon_pending=;.*Expires=Thu, 01 Jan 1970/,
      )
      secrets.ids.push(session.split('=')[1]!)
      expect((await request(server).get('/api/auth/me').set('Cookie', session)).body).toMatchObject(
        {
          email: EMAIL,
          isInstanceAdmin: true,
        },
      )
      expect((await csrfPost(server, '/api/auth/logout', session)).status).toBe(204)

      // -- Le jeton est mort --
      expect((await request(server).get(`/api/auth/invitations/${secrets.token}`)).status).toBe(404)
      expect(
        (
          await csrfPost(server, `/api/auth/invitations/${secrets.token}/password`).send({
            password: PASSWORD,
          })
        ).status,
      ).toBe(404)

      // -- Reconnexion : mot de passe puis code d'authentificateur --
      const login = note(
        await csrfPost(server, '/api/auth/login').send({ email: EMAIL, password: PASSWORD }),
      )
      expect(login.status).toBe(200)
      expect(login.body).toEqual({ factors: ['totp', 'recovery'] })
      expect(cookiePair(login, 'jalon_sid')).toBeNull()
      const loginCookie = cookiePair(login, 'jalon_pending')!
      secrets.ids.push(loginCookie.split('=')[1]!)
      const secondCode = totpCode(secrets.secret, 1)
      secrets.totp.push(secondCode)
      const totp = note(
        await csrfPost(server, '/api/auth/login/totp', loginCookie).send({ code: secondCode }),
      )
      expect(totp.status).toBe(204)
      const afterTotp = cookiePair(totp, 'jalon_sid')!
      secrets.ids.push(afterTotp.split('=')[1]!)
      expect((await request(server).get('/api/auth/me').set('Cookie', afterTotp)).status).toBe(200)
      await csrfPost(server, '/api/auth/logout', afterTotp)

      // -- Reconnexion : code de secours, à usage unique --
      const recoveryCode = secrets.codes[0]!.toLowerCase().replaceAll('-', ' ')
      const again = await csrfPost(server, '/api/auth/login').send({
        email: EMAIL,
        password: PASSWORD,
      })
      const viaRecovery = note(
        await csrfPost(
          server,
          '/api/auth/login/recovery',
          cookiePair(again, 'jalon_pending')!,
        ).send({
          code: recoveryCode,
        }),
      )
      expect(viaRecovery.status).toBe(204)
      expect(
        (
          await request(server)
            .get('/api/auth/me')
            .set('Cookie', cookiePair(viaRecovery, 'jalon_sid')!)
        ).status,
      ).toBe(200)
      const second = await csrfPost(server, '/api/auth/login').send({
        email: EMAIL,
        password: PASSWORD,
      })
      const reuse = await csrfPost(
        server,
        '/api/auth/login/recovery',
        cookiePair(second, 'jalon_pending')!,
      ).send({
        code: recoveryCode,
      })
      expect(reuse.status).toBe(401)
    })

    const audit = JSON.stringify(
      await context.prisma.auditEvent.findMany({
        where: { OR: [{ actorId: await userId() }, { targetType: 'invitation' }] },
      }),
    )
    const everything = [logs, audit, ...seen].join('\n')
    const forbidden = [
      PASSWORD,
      secrets.token,
      secrets.secret,
      ...secrets.codes,
      ...secrets.totp,
      ...secrets.ids,
    ]
    for (const value of forbidden) {
      expect(everything, value).not.toContain(value)
    }
    expect(JSON.parse(audit).map((event: { action: string }) => event.action)).toEqual(
      expect.arrayContaining([
        'invitation.create',
        'invitation.password_set',
        'enrollment.totp.confirmed',
        'account.activated',
        'auth.password.success',
        'auth.totp.success',
        'auth.recovery.success',
      ]),
    )
  })

  const userId = async (): Promise<string> =>
    (await context.prisma.user.findUniqueOrThrow({ where: { email: EMAIL } })).id
})
