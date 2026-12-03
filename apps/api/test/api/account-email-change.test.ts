import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { EmailChangeRepo } from '../../src/account/email-change.repo.js'
import { hashToken } from '../../src/crypto/token.js'
import { MailService } from '../../src/mail/mail.service.js'
import { MaintenanceRunner } from '../../src/maintenance/maintenance-runner.service.js'
import { SessionService } from '../../src/session/session.service.js'
import { createAccountsApp, PASSWORD, captureLogs } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, signedIn } from '../support/admin.js'
import type { SignedIn } from '../support/admin.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@email-change.example.test'
const CHANGE = '/api/account/email/change'
const CONFIRM = '/api/account/email/confirm'

/** Attend qu'un courriel adressé à `to` soit parti : l'envoi n'est pas attendu par la requête. */
const mailTo = async (context: AccountsContext, to: string, tries = 40) => {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    const found = context.mail.sent.find((mail) => mail.to === to)
    if (found !== undefined) {
      return found
    }
    await new Promise((resolve) => setTimeout(resolve, 25))
  }

  return undefined
}

const tokenOf = (text: string): string =>
  /confirmer-courriel=([A-Za-z0-9_-]{43})/.exec(text)?.[1] ?? ''

describe("changement d'adresse du compte connecté", () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  beforeEach(() => {
    context.mail.sent.length = 0
  })

  afterEach(async () => {
    await context.prisma.oAuthConnection.deleteMany({
      where: { client: { clientId: { endsWith: SUFFIX } } },
    })
    await context.prisma.oAuthClient.deleteMany({ where: { clientId: { endsWith: SUFFIX } } })
    await context.prisma.user.deleteMany({ where: { email: { endsWith: SUFFIX } } })
    await flushTestValkey(context.valkey.client)
  })

  const request = (account: SignedIn, newEmail: string, currentPassword = PASSWORD) =>
    call(context, 'post', CHANGE, account.session).send({ currentPassword, newEmail })

  const requested = async (name: string, newName: string) => {
    const account = await signedIn(context, `${name}${SUFFIX}`)
    const sent = await request(account, `${newName}${SUFFIX}`)
    const mail = await mailTo(context, `${newName}${SUFFIX}`)

    return { account, sent, mail, token: tokenOf(mail?.text ?? '') }
  }

  it("envoie un lien à la nouvelle adresse et un avis à l'ancienne, et ne change rien avant l'ouverture du lien", async () => {
    const { account, sent, mail } = await requested('old', 'fresh')
    const notice = await mailTo(context, `old${SUFFIX}`)

    expect(sent.status).toBe(202)
    expect(mail?.subject).toContain('Confirmez')
    expect(mail?.text).toContain('/compte/profil#confirmer-courriel=')
    expect(mail?.text).toContain('/compte/notifications')
    expect(notice?.text).toContain(`fresh${SUFFIX}`)
    expect(notice?.text).not.toContain('confirmer-courriel')
    expect(
      (await context.prisma.user.findUniqueOrThrow({ where: { id: account.userId } })).email,
    ).toBe(`old${SUFFIX}`)
  })

  it("un lien ouvert par la personne connectée applique l'adresse, ferme les autres sessions et les assistants, et se journalise", async () => {
    const { account, token } = await requested('keep', 'kept')
    const sessions = context.app.get(SessionService)
    const other = await sessions.create({
      userId: account.userId,
      ip: null,
      userAgent: null,
      method: 'local',
    })
    const connection = await context.prisma.oAuthClient.create({
      data: {
        clientId: `c-${SUFFIX}`,
        redirectUris: ['http://127.0.0.1/cb'],
        refreshAllowed: false,
      },
    })
    await context.prisma.oAuthConnection.create({
      data: {
        userId: account.userId,
        clientId: connection.id,
        access: 'read',
        resource: 'http://localhost/api/mcp',
        expiresAt: new Date(Date.now() + 3600_000),
      },
    })

    const done = await call(context, 'post', CONFIRM, account.session).send({ token })

    expect(done.status).toBe(204)
    expect(
      (await context.prisma.user.findUniqueOrThrow({ where: { id: account.userId } })).email,
    ).toBe(`kept${SUFFIX}`)
    expect(await sessions.read(other)).toBeNull()
    expect((await call(context, 'get', '/api/auth/me', account.session)).status).toBe(200)
    expect(
      await context.prisma.oAuthConnection.count({
        where: { userId: account.userId, revokedAt: null },
      }),
    ).toBe(0)
    const audit = await context.prisma.auditEvent.findFirst({
      where: { actorId: account.userId, action: 'account.email.changed' },
    })
    expect(audit?.data).toMatchObject({ revokedSessions: 1 })
    expect(JSON.stringify(audit)).not.toContain(token)
  })

  it('le lien est à usage unique', async () => {
    const { account, token } = await requested('once', 'once2')

    const first = await call(context, 'post', CONFIRM, account.session).send({ token })
    const second = await call(context, 'post', CONFIRM, account.session).send({ token })

    expect([first.status, second.status]).toEqual([204, 404])
  })

  it("un lien expiré, inconnu ou mal formé répond la même chose, et celui d'une autre personne ne sert pas", async () => {
    const { account, token } = await requested('exp', 'exp2')
    const stranger = await signedIn(context, `stranger${SUFFIX}`)
    await context.prisma.emailChange.updateMany({
      where: { userId: account.userId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    })

    const expired = await call(context, 'post', CONFIRM, account.session).send({ token })
    const unknown = await call(context, 'post', CONFIRM, account.session).send({
      token: 'A'.repeat(43),
    })
    const malformed = await call(context, 'post', CONFIRM, account.session).send({ token: 'court' })
    await context.prisma.emailChange.updateMany({
      where: { userId: account.userId },
      data: { expiresAt: new Date(Date.now() + 3600_000) },
    })
    const foreign = await call(context, 'post', CONFIRM, stranger.session).send({ token })

    expect([expired.status, unknown.status, malformed.status, foreign.status]).toEqual([
      404, 404, 404, 404,
    ])
    expect(expired.body).toEqual(unknown.body)
    expect(foreign.body).toEqual(unknown.body)
    expect(
      (await context.prisma.user.findUniqueOrThrow({ where: { id: account.userId } })).email,
    ).toBe(`exp${SUFFIX}`)
  })

  it("garde le jeton sous forme d'empreinte, jamais dans le journal ni dans la base", async () => {
    const account = await signedIn(context, `hash${SUFFIX}`)
    let logs = ''
    logs = await captureLogs(async () => {
      await request(account, `hash2${SUFFIX}`)
      await mailTo(context, `hash2${SUFFIX}`)
    })
    const token = tokenOf(
      context.mail.sent.find((mail) => mail.to === `hash2${SUFFIX}`)?.text ?? '',
    )

    const row = await context.prisma.emailChange.findFirstOrThrow({
      where: { userId: account.userId },
    })

    expect(token).toHaveLength(43)
    expect(row.tokenHash).toBe(hashToken(token))
    expect(JSON.stringify(row)).not.toContain(token)
    expect(logs).not.toContain(token)
  })

  it('exige le mot de passe actuel : un mot de passe faux est refusé (403) et rien ne part', async () => {
    const account = await signedIn(context, `wrong${SUFFIX}`)

    const refused = await request(account, `wrong2${SUFFIX}`, 'pas le bon mot de passe')

    expect(refused.status).toBe(403)
    expect(await mailTo(context, `wrong2${SUFFIX}`, 4)).toBeUndefined()
    expect(await context.prisma.emailChange.count({ where: { userId: account.userId } })).toBe(0)
  })

  describe('une adresse qui appartient déjà à un compte', () => {
    it("répond exactement comme une adresse libre, n'envoie jamais de confirmation, mais avise l'ancienne adresse", async () => {
      const taken = await signedIn(context, `taken${SUFFIX}`)
      const free = await signedIn(context, `requester${SUFFIX}`)

      const toTaken = await request(free, `taken${SUFFIX}`)
      const toFree = await request(
        await signedIn(context, `requester2${SUFFIX}`),
        `nobody${SUFFIX}`,
      )
      await mailTo(context, `nobody${SUFFIX}`)
      await mailTo(context, `requester${SUFFIX}`)

      expect(toTaken.status).toBe(toFree.status)
      expect(toTaken.body).toEqual(toFree.body)
      expect(Object.keys(toTaken.headers).sort()).toEqual(
        Object.keys(toFree.headers)
          .sort()
          .filter((name) => name !== 'set-cookie'),
      )
      expect(context.mail.sent.some((mail) => mail.to === `taken${SUFFIX}`)).toBe(false)
      expect(context.mail.sent.some((mail) => mail.to === `requester${SUFFIX}`)).toBe(true)
      expect(taken.email).toBe(`taken${SUFFIX}`)
    })

    it("la même adresse en majuscules est reconnue, et l'adresse actuelle n'envoie rien", async () => {
      const account = await signedIn(context, `same${SUFFIX}`)
      await signedIn(context, `other${SUFFIX}`)

      const upper = await request(account, `OTHER${SUFFIX}`.toUpperCase())
      const same = await request(account, `same${SUFFIX}`)

      expect([upper.status, same.status]).toEqual([202, 202])
      expect(context.mail.sent.some((mail) => /Confirmez/.test(mail.subject))).toBe(false)
    })

    it("un lien déjà envoyé échoue sans rien dire quand l'adresse a été prise entre-temps", async () => {
      const { account, token } = await requested('late', 'late2')
      await signedIn(context, `late2${SUFFIX}`)

      const done = await call(context, 'post', CONFIRM, account.session).send({ token })

      expect(done.status).toBe(404)
      expect(
        (await context.prisma.user.findUniqueOrThrow({ where: { id: account.userId } })).email,
      ).toBe(`late${SUFFIX}`)
    })
  })

  it('une demande remplace la précédente : le premier lien ne sert plus', async () => {
    const account = await signedIn(context, `twice${SUFFIX}`)
    await request(account, `twice1${SUFFIX}`)
    const firstMail = await mailTo(context, `twice1${SUFFIX}`)
    // Le délai entre deux envois passé, une deuxième demande remplace la première.
    await context.prisma.emailChange.updateMany({
      where: { userId: account.userId },
      data: { createdAt: new Date(Date.now() - 120_000) },
    })
    await request(account, `twice2${SUFFIX}`)
    const secondMail = await mailTo(context, `twice2${SUFFIX}`)

    const first = await call(context, 'post', CONFIRM, account.session).send({
      token: tokenOf(firstMail?.text ?? ''),
    })
    const second = await call(context, 'post', CONFIRM, account.session).send({
      token: tokenOf(secondMail?.text ?? ''),
    })

    expect([first.status, second.status]).toEqual([404, 204])
  })

  it("une demande répétée dans la minute n'envoie pas de nouveau courriel", async () => {
    const account = await signedIn(context, `flood${SUFFIX}`)

    await request(account, `flood1${SUFFIX}`)
    await mailTo(context, `flood1${SUFFIX}`)
    const again = await request(account, `flood2${SUFFIX}`)

    expect(again.status).toBe(202)
    expect(await mailTo(context, `flood2${SUFFIX}`, 4)).toBeUndefined()
  })

  it("n'est pas offert sans serveur de courrier, et refusé alors (409)", async () => {
    const account = await signedIn(context, `nomail${SUFFIX}`)
    const mail = context.app.get(MailService)
    const original = mail.isConfigured.bind(mail)
    mail.isConfigured = () => Promise.resolve(false)
    try {
      const view = await call(context, 'get', '/api/account/profile', account.session)
      const refused = await request(account, `nomail2${SUFFIX}`)

      expect(view.body.emailChange).toBe('mail_unconfigured')
      expect(refused.status).toBe(409)
      expect(refused.body.reason).toBe('mail_unconfigured')
    } finally {
      mail.isConfigured = original
    }
  })

  it("n'est pas offert à un compte qui se connecte par le fournisseur : pas de mot de passe", async () => {
    const user = await context.prisma.user.create({
      data: { email: `sso${SUFFIX}`, displayName: 'Alex', status: 'active' },
    })
    const id = await context.app
      .get(SessionService)
      .create({ userId: user.id, ip: null, userAgent: null, method: 'gitlab' })
    const session = `jalon_sid=${id}`

    const view = await call(context, 'get', '/api/account/profile', session)
    const refused = await call(context, 'post', CHANGE, session).send({
      currentPassword: 'x',
      newEmail: `sso2${SUFFIX}`,
    })

    expect(view.body.emailChange).toBe('no_password')
    expect(refused.status).toBe(409)
  })

  it('refuse une adresse invalide, et la maintenance purge les demandes échues', async () => {
    const account = await signedIn(context, `purge${SUFFIX}`)
    const invalid = await request(account, 'pas-une-adresse')
    await context.app
      .get(EmailChangeRepo)
      .replace(account.userId, `purge2${SUFFIX}`, 'h'.repeat(64), new Date(Date.now() - 1000))

    const result = await context.app.get(MaintenanceRunner).runJob('account.purge-email-changes')

    expect(invalid.status).toBe(409)
    expect(result).toMatchObject({ status: 'ok', count: 1 })
    expect(await context.prisma.emailChange.count({ where: { userId: account.userId } })).toBe(0)
  })
})
