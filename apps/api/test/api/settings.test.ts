import { createServer } from 'node:net'
import type { Server } from 'node:net'

import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AppModule } from '../../src/app.module.js'
import { configureApp } from '../../src/app.setup.js'
import { PrismaService } from '../../src/database/prisma.service.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'
import { captureLogs, createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, signedIn } from '../support/admin.js'
import type { SignedIn } from '../support/admin.js'
import {
  FAKE_CLIENT_ID,
  FAKE_CLIENT_SECRET,
  FakeOidcProvider,
} from '../support/fake-oidc-provider.js'
import { signInWithProvider } from '../support/oidc.js'
import type { OidcContext } from '../support/oidc.js'
import { flushTestValkey } from '../support/valkey-test.js'

const MAIL_SECRET = 'mot-de-passe-secret-du-courrier'
const MAIL = {
  host: 'smtp.example.com',
  port: 587,
  security: 'starttls',
  user: 'robot',
  password: MAIL_SECRET,
  fromName: '',
  fromAddress: 'jalon@example.com',
}

const cleanSettings = async (prisma: PrismaService, valkey: ValkeyService): Promise<void> => {
  await prisma.instanceSetting.deleteMany({
    where: {
      OR: [
        { key: { startsWith: 'mail.' } },
        { key: { startsWith: 'oidc.' } },
        { key: { startsWith: 'instance.' } },
      ],
    },
  })
  await prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
  await flushTestValkey(valkey.client)
}

/** Application complète dont le transport de courrier est le vrai, pour que les essais passent par la politique d'adresse. */
const createRealMailApp = async (env: Record<string, string> = {}): Promise<AccountsContext> => {
  Object.assign(process.env, env)
  try {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    const app = moduleRef.createNestApplication()
    configureApp(app)
    await app.init()

    return {
      app,
      prisma: app.get(PrismaService),
      valkey: app.get(ValkeyService),
      server: () => app.getHttpServer(),
    } as AccountsContext
  } finally {
    for (const key of Object.keys(env)) {
      delete process.env[key]
    }
  }
}

describe('réglages : lecture, écriture et effet sans redémarrage', () => {
  let context: AccountsContext
  let admin: SignedIn

  beforeAll(async () => {
    context = await createAccountsApp()
    admin = await signedIn(context, 'reglages@example.test', true)
  })

  afterAll(async () => {
    await cleanSettings(context.prisma, context.valkey)
    await context.app.close()
  })

  it("rend les défauts quand rien n'est écrit", async () => {
    const response = await call(context, 'get', '/api/admin/settings', admin.session)

    expect(response.status).toBe(200)
    expect(response.body.general.name).toEqual({ value: 'Jalon', source: 'default', locked: false })
    expect(response.body.mail.configured).toBe(false)
    expect(response.body.mail.host.value).toBeNull()
    expect(response.body.sso.configured).toBe(false)
    expect(response.body.environment.appOrigin).toBe('http://localhost:5180')
    expect(response.body.environment.items.length).toBeGreaterThan(10)
  })

  it("applique un changement de nom aussitôt, à l'interface comme aux courriels, et l'audite", async () => {
    const save = await call(context, 'put', '/api/admin/settings/general', admin.session).send({
      name: 'Atelier',
      timezone: 'America/Montreal',
      dateFormat: 'short',
    })
    expect(save.status).toBe(204)

    const info = await request(context.server()).get('/api/instance')
    expect(info.body).toEqual({
      configured: true,
      name: 'Atelier',
      timezone: 'America/Montreal',
      dateFormat: 'short',
      language: 'fr',
    })
    await context.invitations.create({ email: 'invite@example.test' })
    const mail = context.mail.sent.at(-1)!
    expect(mail.subject).toBe('Invitation à rejoindre Atelier')
    expect(mail.text).toContain('Atelier')

    const audit = await context.prisma.auditEvent.findFirstOrThrow({
      where: { action: 'settings.update', actorId: admin.userId },
      orderBy: { createdAt: 'desc' },
    })
    expect(audit.data).toMatchObject({ section: 'general', values: { 'instance.name': 'Atelier' } })
  })

  it('refuse une valeur invalide sans rien écrire', async () => {
    const response = await call(context, 'put', '/api/admin/settings/general', admin.session).send({
      name: 'x',
      timezone: 'Mars/Phobos',
      dateFormat: 'long',
    })

    expect(response.status).toBe(400)
    expect((await request(context.server()).get('/api/instance')).body.name).toBe('Atelier')
  })

  it('chiffre le mot de passe du courrier et ne le renvoie nulle part', async () => {
    const logs = await captureLogs(async () => {
      const save = await call(context, 'put', '/api/admin/settings/mail', admin.session).send(MAIL)
      expect(save.status).toBe(204)
    })
    const view = await call(context, 'get', '/api/admin/settings', admin.session)
    const events = await context.prisma.auditEvent.findMany({ where: { actorId: admin.userId } })
    const rows = await context.prisma.instanceSetting.findMany()

    expect(view.body.mail.password.set).toBe(true)
    expect(typeof view.body.mail.password.setAt).toBe('string')
    expect(view.body.mail.host).toMatchObject({
      value: 'smtp.example.com',
      source: 'database',
      locked: false,
    })
    for (const text of [
      JSON.stringify(view.body),
      JSON.stringify(events),
      JSON.stringify(rows),
      logs,
    ]) {
      expect(text).not.toContain(MAIL_SECRET)
    }
    expect(rows.find((row) => row.key === 'mail.password')?.sealed).toBeTruthy()
  })

  it("garde le mot de passe quand l'écriture suivante n'en porte pas, l'efface sur null", async () => {
    await call(context, 'put', '/api/admin/settings/mail', admin.session).send({
      ...MAIL,
      password: undefined,
      fromName: 'Autre nom',
    })
    let view = await call(context, 'get', '/api/admin/settings', admin.session)
    expect(view.body.mail.password.set).toBe(true)
    expect(view.body.mail.fromName.value).toBe('Autre nom')

    for (const change of [{ host: 'autre.example.com' }, { port: 2525 }, { user: 'autre' }]) {
      const refused = await call(context, 'put', '/api/admin/settings/mail', admin.session).send({
        ...MAIL,
        password: undefined,
        ...change,
      })
      expect(refused.status).toBe(400)
      expect(refused.body.reason).toBe('secret_required')
    }
    view = await call(context, 'get', '/api/admin/settings', admin.session)
    expect(view.body.mail.host.value).toBe(MAIL.host)
    expect(view.body.mail.password.set).toBe(true)

    await call(context, 'put', '/api/admin/settings/mail', admin.session).send({
      ...MAIL,
      password: null,
    })
    view = await call(context, 'get', '/api/admin/settings', admin.session)
    expect(view.body.mail.password.set).toBe(false)
  })

  it("envoie le message d'essai à l'administrateur et ne rend que la classe du résultat", async () => {
    const ok = await call(context, 'post', '/api/admin/settings/mail/test', admin.session)
    expect(ok.body).toEqual({ result: 'delivered' })
    expect(context.mail.sent.at(-1)?.to).toBe('reglages@example.test')

    context.mail.failing = true
    const failed = await call(context, 'post', '/api/admin/settings/mail/test', admin.session)
    context.mail.failing = false
    expect(failed.body).toEqual({ result: 'failed' })
    expect(JSON.stringify(failed.body)).not.toContain('SMTP indisponible')
  })

  it("efface la configuration du courrier d'un coup", async () => {
    expect((await call(context, 'delete', '/api/admin/settings/mail', admin.session)).status).toBe(
      204,
    )
    const view = await call(context, 'get', '/api/admin/settings', admin.session)

    expect(view.body.mail.configured).toBe(false)
    expect(view.body.mail.password.set).toBe(false)
  })
})

describe("réglages : l'environnement gagne et verrouille", () => {
  let context: AccountsContext
  let admin: SignedIn

  beforeAll(async () => {
    process.env['SMTP_URL'] = 'smtp://env-user:env-secret@env-host.example.com:2525'
    process.env['MAIL_FROM'] = 'Environnement <env@example.com>'
    try {
      context = await createAccountsApp()
    } finally {
      delete process.env['SMTP_URL']
      delete process.env['MAIL_FROM']
    }
    // Une valeur en base ne l'emporte jamais sur l'environnement.
    await context.prisma.instanceSetting.create({
      data: { key: 'mail.host', value: 'base.example.com' },
    })
    admin = await signedIn(context, 'verrou@example.test', true)
  })

  afterAll(async () => {
    await cleanSettings(context.prisma, context.valkey)
    await context.app.close()
  })

  it("montre la valeur de l'environnement, verrouillée, sans le secret", async () => {
    const view = await call(context, 'get', '/api/admin/settings', admin.session)

    expect(view.body.mail.host).toEqual({
      value: 'env-host.example.com',
      source: 'environment',
      locked: true,
    })
    expect(view.body.mail.port).toMatchObject({ value: 2525, locked: true })
    expect(view.body.mail.user).toMatchObject({ value: 'env-user', locked: true })
    expect(view.body.mail.fromAddress).toMatchObject({ value: 'env@example.com', locked: true })
    expect(view.body.mail.password).toEqual({
      set: true,
      setAt: null,
      source: 'environment',
      locked: true,
    })
    expect(JSON.stringify(view.body)).not.toContain('env-secret')
  })

  it("refuse de modifier ce que l'environnement impose, et accepte de le renvoyer tel quel", async () => {
    const changed = await call(context, 'put', '/api/admin/settings/mail', admin.session).send({
      ...MAIL,
      host: 'autre.example.com',
    })
    expect(changed.status).toBe(409)
    expect(changed.body.reason).toBe('locked')

    const password = await call(context, 'put', '/api/admin/settings/mail', admin.session).send({
      host: 'env-host.example.com',
      port: 2525,
      security: 'starttls',
      user: 'env-user',
      password: 'nouveau',
      fromName: 'Environnement',
      fromAddress: 'env@example.com',
    })
    expect(password.status).toBe(409)

    const same = await call(context, 'put', '/api/admin/settings/mail', admin.session).send({
      host: 'env-host.example.com',
      port: 2525,
      security: 'starttls',
      user: 'env-user',
      fromName: 'Environnement',
      fromAddress: 'env@example.com',
    })
    expect(same.status).toBe(204)
    expect((await call(context, 'delete', '/api/admin/settings/mail', admin.session)).status).toBe(
      409,
    )
  })
})

describe("réglages : connexion unique saisie dans l'interface", () => {
  let context: OidcContext
  let admin: SignedIn

  beforeAll(async () => {
    const base = await createAccountsApp()
    context = { ...base, provider: await FakeOidcProvider.start() }
    admin = await signedIn(context, 'sso@example.test', true)
  })

  afterAll(async () => {
    await cleanSettings(context.prisma, context.valkey)
    await context.app.close()
    await context.provider.stop()
  })

  it("teste l'émetteur : ok, injoignable, ou document faux", async () => {
    const ok = await call(context, 'post', '/api/admin/settings/sso/test', admin.session).send({
      issuer: context.provider.issuer,
    })
    expect(ok.body).toEqual({ result: 'ok' })

    const down = await call(context, 'post', '/api/admin/settings/sso/test', admin.session).send({
      issuer: 'http://127.0.0.1:1',
    })
    expect(down.body).toEqual({ result: 'unreachable' })

    context.provider.fault = 'discovery_down'
    const bad = await call(context, 'post', '/api/admin/settings/sso/test', admin.session).send({
      issuer: context.provider.issuer,
    })
    context.provider.fault = null
    expect(bad.body).toEqual({ result: 'invalid_document' })

    const none = await call(context, 'post', '/api/admin/settings/sso/test', admin.session).send({})
    expect(none.body).toEqual({ result: 'not_configured' })
  })

  it('exige un secret à la première écriture, puis connecte avec la configuration saisie', async () => {
    const body = {
      issuer: context.provider.issuer,
      clientId: FAKE_CLIENT_ID,
      buttonLabel: 'Notre GitLab',
      accessRequests: true,
    }
    const missing = await call(context, 'put', '/api/admin/settings/sso', admin.session).send(body)
    expect(missing.status).toBe(400)

    const logs = await captureLogs(async () => {
      const saved = await call(context, 'put', '/api/admin/settings/sso', admin.session).send({
        ...body,
        clientSecret: FAKE_CLIENT_SECRET,
      })
      expect(saved.status).toBe(204)
    })
    const methods = await request(context.server()).get('/api/auth/methods')
    expect(methods.body).toEqual({ password: true, gitlab: true, ssoLabel: 'Notre GitLab' })

    const view = await call(context, 'get', '/api/admin/settings', admin.session)
    const events = await context.prisma.auditEvent.findMany({ where: { actorId: admin.userId } })
    for (const text of [
      JSON.stringify(view.body),
      JSON.stringify(events),
      logs,
      JSON.stringify(methods.body),
    ]) {
      expect(text).not.toContain(FAKE_CLIENT_SECRET)
    }
    expect(view.body.sso.clientSecret.set).toBe(true)

    const invited = await context.invitations.create({ email: 'unique@example.test' })
    const journey = await signInWithProvider(context, {
      identity: {
        sub: '77',
        email: 'unique@example.test',
        name: 'Unique',
        preferred_username: 'unique',
      },
      invitation: invited.link.split('/').at(-1)!,
    })
    expect(journey.session).not.toBeNull()
  })

  it("sans demande d'accès, une identité inconnue est refusée au lieu de rejoindre la file", async () => {
    await call(context, 'put', '/api/admin/settings/sso', admin.session).send({
      issuer: context.provider.issuer,
      clientId: FAKE_CLIENT_ID,
      buttonLabel: 'Notre GitLab',
      accessRequests: false,
    })
    const journey = await signInWithProvider(context, {
      identity: {
        sub: '88',
        email: 'inconnu@example.test',
        name: 'Inconnu',
        preferred_username: 'inconnu',
      },
    })

    expect(journey.session).toBeNull()
    expect(
      await context.prisma.accessRequest.count({ where: { email: 'inconnu@example.test' } }),
    ).toBe(0)
  })

  it('efface la connexion unique', async () => {
    expect((await call(context, 'delete', '/api/admin/settings/sso', admin.session)).status).toBe(
      204,
    )

    expect((await request(context.server()).get('/api/auth/methods')).body.gitlab).toBe(false)
  })
})

describe('réglages : les essais ne servent ni à joindre le réseau interne ni à lire une réponse', () => {
  let strict: AccountsContext
  let adminStrict: SignedIn
  let banner: Server
  let bannerPort: number
  let open: AccountsContext
  let adminOpen: SignedIn

  beforeAll(async () => {
    strict = await createRealMailApp({ OUTBOUND_ALLOW_PRIVATE_NETWORKS: 'false' })
    adminStrict = await signedIn(strict, 'strict@example.test', true)
    // Un serveur qui répond par une bannière qu'un essai ne doit jamais relayer.
    banner = createServer((socket) => {
      socket.write('220 BANNIERE-SECRETE-DU-SERVEUR\r\n')
      socket.on('data', () => socket.end('554 BANNIERE-SECRETE-DU-SERVEUR refus\r\n'))
    })
    await new Promise<void>((resolve) => banner.listen(0, '127.0.0.1', resolve))
    bannerPort = (banner.address() as { port: number }).port
    open = await createRealMailApp()
    adminOpen = await signedIn(open, 'open@example.test', true)
  })

  afterAll(async () => {
    await cleanSettings(strict.prisma, strict.valkey)
    await strict.app.close()
    await open.app.close()
    await new Promise<void>((resolve) => banner.close(() => resolve()))
  })

  const saveMail = (context: AccountsContext, admin: SignedIn, host: string, port: number) =>
    call(context, 'put', '/api/admin/settings/mail', admin.session).send({
      ...MAIL,
      host,
      port,
      password: undefined,
      user: null,
    })

  it("refuse un hôte privé, de boucle locale ou « localhost » pour le courrier quand l'environnement l'exige", async () => {
    for (const host of ['127.0.0.1', 'localhost', '10.0.0.5', '169.254.169.254']) {
      await saveMail(strict, adminStrict, host, bannerPort)
      const result = await call(
        strict,
        'post',
        '/api/admin/settings/mail/test',
        adminStrict.session,
      )

      expect([host, result.body]).toEqual([host, { result: 'address_refused' }])
    }
  })

  it("refuse un émetteur privé pour la connexion unique quand l'environnement l'exige", async () => {
    for (const issuer of [
      'http://127.0.0.1:9',
      'https://localhost',
      'https://10.1.2.3',
      'https://169.254.169.254',
    ]) {
      const result = await call(
        strict,
        'post',
        '/api/admin/settings/sso/test',
        adminStrict.session,
      ).send({ issuer })

      expect([issuer, result.body]).toEqual([issuer, { result: 'address_refused' }])
    }
  })

  it('ne relaie pas la bannière ni la réponse du serveur de courrier', async () => {
    await saveMail(open, adminOpen, '127.0.0.1', bannerPort)
    const response = await call(open, 'post', '/api/admin/settings/mail/test', adminOpen.session)

    expect(response.status).toBe(200)
    expect(Object.keys(response.body)).toEqual(['result'])
    expect(['rejected', 'failed', 'unreachable', 'tls_failed']).toContain(response.body.result)
    expect(JSON.stringify(response.body)).not.toContain('BANNIERE')
  })

  it("ne relaie pas le contenu de la réponse de l'émetteur", async () => {
    const issuer = new URL(`http://127.0.0.1:${bannerPort}`).href
    const response = await call(
      open,
      'post',
      '/api/admin/settings/sso/test',
      adminOpen.session,
    ).send({ issuer })

    expect(Object.keys(response.body)).toEqual(['result'])
    expect(JSON.stringify(response.body)).not.toContain('BANNIERE')
  })
})
