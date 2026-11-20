import { SETUP_TOKEN_HEADER } from '@jalon/shared'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { SettingRepo } from '../../src/settings/setting.repo.js'
import { SetupTokenService } from '../../src/setup/setup-token.service.js'
import type { AccountsContext } from '../support/accounts.js'
import { csrfPost, PASSWORD, cookiePair, totpCode, createAccountsApp } from '../support/accounts.js'
import { openSetupWorld } from '../support/setup-world.js'
import { TEST_APP_ORIGIN } from '../support/test-env.js'
import { flushTestValkey } from '../support/valkey-test.js'

const ADMIN_EMAIL = 'installer@example.test'

const send = (
  context: AccountsContext,
  method: 'get' | 'put' | 'post',
  path: string,
  token?: string,
): request.Test => {
  const test = request(context.server())
    [method](path)
    .set('X-Jalon-CSRF', '1')
    .set('Origin', TEST_APP_ORIGIN)

  return token === undefined ? test : test.set(SETUP_TOKEN_HEADER, token)
}

const INSTANCE_BODY = { name: 'Atelier', timezone: 'Europe/Paris', dateFormat: 'long' }

/** Les cinq routes de l'installation, avec un corps qui serait accepté avec le bon jeton. */
const ROUTES: readonly [method: 'get' | 'put' | 'post', path: string, body?: object][] = [
  ['get', '/api/setup/state'],
  ['put', '/api/setup/instance', INSTANCE_BODY],
  [
    'put',
    '/api/setup/mail',
    {
      host: 'mail.example.com',
      port: 587,
      security: 'starttls',
      user: null,
      fromName: '',
      fromAddress: 'jalon@example.com',
    },
  ],
  ['post', '/api/setup/mail/test', { to: 'a@example.com' }],
  ['post', '/api/setup/administrator', { email: ADMIN_EMAIL, displayName: 'Installateur' }],
]

/** Parcours d'enrôlement de l'administrateur d'installation jusqu'à `complete` (non compris). */
const enroll = async (context: AccountsContext, invitationToken: string): Promise<string> => {
  const password = await csrfPost(
    context.server(),
    `/api/auth/invitations/${invitationToken}/password`,
  ).send({ password: PASSWORD })
  const cookie = cookiePair(password, 'jalon_pending')!
  const start = await csrfPost(context.server(), '/api/auth/enrollment/totp/start', cookie)
  await csrfPost(context.server(), '/api/auth/enrollment/totp/confirm', cookie).send({
    code: totpCode(start.body.secret),
  })

  return cookie
}

describe('installation : ouverte, avec ou sans jeton', () => {
  let context: AccountsContext
  let restore: () => Promise<void>
  let tokens: SetupTokenService

  beforeAll(async () => {
    context = await createAccountsApp()
    restore = await openSetupWorld(context)
    tokens = context.app.get(SetupTokenService)
  })

  afterEach(async () => {
    await flushTestValkey(context.valkey.client)
  })

  afterAll(async () => {
    await context.prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
    await restore()
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it("annonce « non installée » sans rien d'autre", async () => {
    const response = await request(context.server()).get('/api/instance')

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ configured: false })
  })

  it('refuse chaque route sans jeton, avec un faux jeton ou un jeton mal formé, par le même 404', async () => {
    const closedBody = {
      statusCode: 404,
      message: (await request(context.server()).get('/api/inconnue')).body.message,
    }
    for (const [method, path, body] of ROUTES) {
      for (const token of [undefined, 'x', 'A'.repeat(43)]) {
        const response = await send(context, method, path, token).send(body)
        expect([method, path, token, response.status, response.body]).toEqual([
          method,
          path,
          token,
          404,
          expect.objectContaining(closedBody),
        ])
      }
    }
  })

  it("ne laisse rien deviner de la configuration à qui n'a pas le jeton", async () => {
    const texts: string[] = []
    for (const [method, path, body] of ROUTES) {
      texts.push(JSON.stringify((await send(context, method, path).send(body)).body))
    }
    texts.push(JSON.stringify((await request(context.server()).get('/api/instance')).body))

    for (const text of texts) {
      expect(text).not.toMatch(/localhost|smtp|jalon_test|APP_|chiffrement|migration/i)
    }
  })

  it('exige les en-têtes CSRF habituels : le jeton seul ne suffit pas', async () => {
    const issued = (await tokens.issue())!
    const response = await request(context.server())
      .put('/api/setup/instance')
      .set(SETUP_TOKEN_HEADER, issued.token)
      .send(INSTANCE_BODY)

    expect(response.status).toBe(403)
  })

  it('un jeton expiré est refusé comme un jeton faux', async () => {
    const issued = (await tokens.issue(new Date(Date.now() - 25 * 3600_000)))!

    expect((await send(context, 'get', '/api/setup/state', issued.token)).status).toBe(404)
  })

  it('un nouveau jeton invalide le précédent', async () => {
    const first = (await tokens.issue())!
    expect((await send(context, 'get', '/api/setup/state', first.token)).status).toBe(200)
    const second = (await tokens.issue())!

    expect((await send(context, 'get', '/api/setup/state', first.token)).status).toBe(404)
    expect((await send(context, 'get', '/api/setup/state', second.token)).status).toBe(200)
  })

  it("ne garde en base que l'empreinte du jeton", async () => {
    const issued = (await tokens.issue())!
    const row = await context.prisma.instanceSetting.findUniqueOrThrow({
      where: { key: 'setup.token' },
    })

    expect(JSON.stringify(row)).not.toContain(issued.token)
  })

  it("rend l'état et les diagnostics avec le bon jeton, sans valeur secrète", async () => {
    const issued = (await tokens.issue())!
    const response = await send(context, 'get', '/api/setup/state', issued.token)

    expect(response.status).toBe(200)
    expect(response.body.checks.map((check: { id: string }) => check.id)).toEqual([
      'https',
      'encryptionKey',
      'mail',
      'migrations',
      'attachments',
    ])
    expect(response.body.instance.saved).toBe(false)
    expect(JSON.stringify(response.body)).not.toMatch(/postgresql:|redis:|AAAA/)
  })

  it('limite les essais par adresse, jetons faux compris', async () => {
    let last = 0
    for (let attempt = 0; attempt < 61; attempt += 1) {
      last = (await send(context, 'get', '/api/setup/state', 'B'.repeat(43))).status
    }

    expect(last).toBe(429)
  })

  it("n'accepte pas un corps invalide, même avec le bon jeton", async () => {
    const issued = (await tokens.issue())!
    const response = await send(context, 'put', '/api/setup/instance', issued.token).send({
      name: '',
      timezone: 'Mars/Phobos',
      dateFormat: 'x',
    })

    expect(response.status).toBe(400)
  })
})

describe('installation : du premier jeton à la fin', () => {
  let context: AccountsContext
  let restore: () => Promise<void>
  let tokens: SetupTokenService
  let token: string

  beforeAll(async () => {
    context = await createAccountsApp()
    restore = await openSetupWorld(context)
    tokens = context.app.get(SetupTokenService)
    token = (await tokens.issue())!.token
  })

  afterAll(async () => {
    await context.prisma.instanceSetting.deleteMany({ where: { key: { startsWith: 'mail.' } } })
    await context.prisma.instanceSetting.deleteMany({ where: { key: { startsWith: 'instance.' } } })
    await context.prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
    await restore()
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('enregistre le nom, le courrier, puis crée le premier administrateur', async () => {
    expect(
      (await send(context, 'put', '/api/setup/instance', token).send(INSTANCE_BODY)).status,
    ).toBe(204)
    const mail = await send(context, 'put', '/api/setup/mail', token).send({
      host: 'mail.example.com',
      port: 587,
      security: 'starttls',
      user: 'robot',
      password: 'mot-de-passe-du-courrier',
      fromName: '',
      fromAddress: 'jalon@example.com',
    })
    expect(mail.status).toBe(204)

    const test = await send(context, 'post', '/api/setup/mail/test', token).send({
      to: 'moi@example.com',
    })
    expect(test.body).toEqual({ result: 'delivered' })
    expect(context.mail.sent.at(-1)?.to).toBe('moi@example.com')
    expect(context.mail.sent.at(-1)?.subject).toContain('Atelier')

    const state = await send(context, 'get', '/api/setup/state', token)
    expect(state.body.instance).toMatchObject({ name: 'Atelier', saved: true })
    expect(state.body.mail.configured).toBe(true)
    expect(JSON.stringify(state.body)).not.toContain('mot-de-passe-du-courrier')
  })

  it("n'écrit aucun secret dans l'audit ni dans les journaux", async () => {
    const events = await context.prisma.auditEvent.findMany({
      where: { action: { startsWith: 'settings.' } },
    })
    const rows = await context.prisma.instanceSetting.findMany({ where: { key: 'mail.password' } })

    expect(events.length).toBeGreaterThan(0)
    expect(JSON.stringify(events)).not.toContain('mot-de-passe-du-courrier')
    expect(rows[0]?.sealed).toBeTruthy()
    expect(JSON.stringify(rows)).not.toContain('mot-de-passe-du-courrier')
  })

  it("refuse une adresse déjà prise et ne garde qu'une invitation d'installation vivante", async () => {
    const first = await send(context, 'post', '/api/setup/administrator', token).send({
      email: 'premier@example.test',
      displayName: 'Premier',
    })
    const second = await send(context, 'post', '/api/setup/administrator', token).send({
      email: ADMIN_EMAIL,
      displayName: 'Installateur',
    })

    expect([first.status, second.status]).toEqual([200, 200])
    const stale = await request(context.server()).get(
      `/api/auth/invitations/${first.body.invitationToken}`,
    )
    expect(stale.status).toBe(404)
    expect(await context.prisma.user.count({ where: { email: 'premier@example.test' } })).toBe(0)

    const state = await send(context, 'get', '/api/setup/state', token)
    expect(state.body.administratorPending).toBe(true)
  })

  it("termine l'installation, ouvre la session et ferme tout pour toujours", async () => {
    const created = await send(context, 'post', '/api/setup/administrator', token).send({
      email: ADMIN_EMAIL,
      displayName: 'Installateur',
    })
    const cookie = await enroll(context, created.body.invitationToken)
    const complete = await csrfPost(context.server(), '/api/auth/enrollment/complete', cookie).send(
      {
        acknowledged: true,
      },
    )

    expect(complete.status).toBe(200)
    expect(cookiePair(complete, 'jalon_sid')).not.toBeNull()
    expect(complete.body.isInstanceAdmin).toBe(true)
    for (const [method, path, body] of ROUTES) {
      const response = await send(context, method, path, token).send(body)
      expect([path, response.status]).toEqual([path, 404])
    }
    const info = await request(context.server()).get('/api/instance')
    expect(info.body).toMatchObject({ configured: true, name: 'Atelier', timezone: 'Europe/Paris' })
    expect(
      await context.prisma.instanceSetting.count({ where: { key: 'setup.completedAt' } }),
    ).toBe(1)
    expect(await context.prisma.instanceSetting.count({ where: { key: 'setup.token' } })).toBe(0)
  })

  it('ne rouvre pas quand les administrateurs disparaissent, même avec un ancien jeton valide', async () => {
    await context.prisma.roleBinding.deleteMany({
      where: { role: { slug: 'instance-admin' } },
    })
    await context.prisma.user.updateMany({
      where: { email: ADMIN_EMAIL },
      data: { status: 'deactivated' },
    })
    // Un jeton frais posé à la main, comme le ferait une copie d'un ancien lien encore valable.
    await context.app.get(SettingRepo).apply(
      [
        {
          key: 'setup.token',
          value: { hash: 'x', expiresAt: new Date(Date.now() + 1e7).toISOString() },
        },
      ],
      null,
      new Date(),
    )
    const fresh = await createAccountsApp()
    try {
      const info = await request(fresh.server()).get('/api/instance')
      expect(info.body.configured).toBe(true)
      expect((await send(fresh, 'get', '/api/setup/state', token)).status).toBe(404)
      expect(await fresh.app.get(SetupTokenService).issue()).toBeNull()
    } finally {
      await fresh.app.close()
    }
  })
})

describe('installation : deux activations en même temps', () => {
  let context: AccountsContext
  let restore: () => Promise<void>

  beforeAll(async () => {
    context = await createAccountsApp()
    restore = await openSetupWorld(context)
  })

  afterAll(async () => {
    await context.prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
    await restore()
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it("deux fins simultanées du même parcours : une seule gagne, l'autre perd proprement", async () => {
    const token = (await context.app.get(SetupTokenService).issue())!.token
    const created = await send(context, 'post', '/api/setup/administrator', token).send({
      email: ADMIN_EMAIL,
      displayName: 'Installateur',
    })
    const cookie = await enroll(context, created.body.invitationToken)

    const [a, b] = await Promise.all([
      csrfPost(context.server(), '/api/auth/enrollment/complete', cookie).send({
        acknowledged: true,
      }),
      csrfPost(context.server(), '/api/auth/enrollment/complete', cookie).send({
        acknowledged: true,
      }),
    ])

    const [winner, loser] = [a.status, b.status].sort()
    expect(winner).toBe(200)
    // Selon l'instant, la perdante ne retrouve plus l'invitation (401) ou la voit consommée sous ses yeux (404).
    expect([401, 404]).toContain(loser)
    const admins = await context.prisma.roleBinding.count({
      where: { role: { slug: 'instance-admin' } },
    })
    expect(admins).toBe(1)
    expect(
      await context.prisma.instanceSetting.count({ where: { key: 'setup.completedAt' } }),
    ).toBe(1)
  })
})

describe("installation : une activation d'administrateur d'un autre chemin passe devant", () => {
  let context: AccountsContext
  let restore: () => Promise<void>

  beforeAll(async () => {
    context = await createAccountsApp()
    restore = await openSetupWorld(context)
  })

  afterAll(async () => {
    await context.prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
    await restore()
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it("l'invitation d'installation perd : pas de second administrateur, le compte reste invité", async () => {
    const token = (await context.app.get(SetupTokenService).issue())!.token
    const created = await send(context, 'post', '/api/setup/administrator', token).send({
      email: ADMIN_EMAIL,
      displayName: 'Installateur',
    })
    const setupCookie = await enroll(context, created.body.invitationToken)
    // La commande admin:invite crée et fait accepter une autre invitation d'administrateur.
    const other = await context.invitations.create({
      email: 'autre@example.test',
      grantsAdmin: true,
    })
    const otherCookie = await enroll(context, other.link.split('/').at(-1)!)
    const winner = await csrfPost(
      context.server(),
      '/api/auth/enrollment/complete',
      otherCookie,
    ).send({
      acknowledged: true,
    })

    const loser = await csrfPost(
      context.server(),
      '/api/auth/enrollment/complete',
      setupCookie,
    ).send({
      acknowledged: true,
    })

    expect([winner.status, loser.status]).toEqual([200, 401])
    expect(
      await context.prisma.roleBinding.count({ where: { role: { slug: 'instance-admin' } } }),
    ).toBe(1)
    expect((await context.prisma.user.findUnique({ where: { email: ADMIN_EMAIL } }))?.status).toBe(
      'invited',
    )
    expect(
      (
        await send(context, 'post', '/api/setup/administrator', token).send({
          email: 'x@example.test',
          displayName: 'X',
        })
      ).status,
    ).toBe(404)
  })
})
