import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { hashToken } from '../../src/crypto/token.js'
import {
  cookiePair,
  createAccountsApp,
  csrfPost,
  PASSWORD,
  tokenOfLink,
} from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import {
  invite as inviteFor,
  startAndConfirm as startAndConfirmFor,
  withPassword as withPasswordFor,
} from '../support/enrollment.js'
import { flushTestValkey } from '../support/valkey-test.js'

const NEUTRAL_404 = { statusCode: 404, message: 'Introuvable.' }

describe('invitation et mot de passe', () => {
  let context: AccountsContext
  const server = (): ReturnType<AccountsContext['server']> => context.server()

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await context.prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
    await flushTestValkey(context.valkey.client)
  })

  const invite = (grantsAdmin = false): ReturnType<typeof inviteFor> =>
    inviteFor(context, grantsAdmin)
  const withPassword = (grantsAdmin = false): ReturnType<typeof withPasswordFor> =>
    withPasswordFor(context, grantsAdmin)
  const startAndConfirm = (cookie: string): ReturnType<typeof startAndConfirmFor> =>
    startAndConfirmFor(context, cookie)

  describe('lecture et mot de passe', () => {
    it('répond le même 404 neutre pour un jeton inconnu, mal formé, expiré, révoqué et déjà utilisé', async () => {
      const expired = await invite()
      await context.prisma.invitation.update({
        where: { id: expired.id },
        data: { expiresAt: new Date(Date.now() - 1) },
      })
      const results = [`/${'x'.repeat(43)}`, '/court', `/${expired.token}`]
      const revoked = await context.invitations.create({ email: 'revoked@example.test' })
      await context.invitations.revoke(revoked.id, null)
      results.push(`/${tokenOfLink(revoked.link)}`)
      const used = await context.invitations.create({ email: 'used@example.test' })
      const open = (await context.invitations.findOpenByToken(tokenOfLink(used.link)))!
      await context.invitations.accept(open)
      results.push(`/${tokenOfLink(used.link)}`)

      for (const suffix of results) {
        const read = await request(server()).get(`/api/auth/invitations${suffix}`)
        const write = await csrfPost(server(), `/api/auth/invitations${suffix}/password`).send({
          password: PASSWORD,
        })

        expect([read.status, read.body], suffix).toEqual([404, NEUTRAL_404])
        expect([write.status, write.body], suffix).toEqual([404, NEUTRAL_404])
        expect(cookiePair(write, 'jalon_pending')).toBeNull()
      }
    })

    it('refuse un mot de passe trop court, trop long ou courant avec un motif, sans rien enregistrer', async () => {
      const { token, userId } = await invite()
      const attempt = (password: string): request.Test =>
        csrfPost(server(), `/api/auth/invitations/${token}/password`).send({ password })

      const short = await attempt('court')
      const long = await attempt('a1!'.repeat(80))
      const common = await attempt('passwordpassword')

      expect([short.status, short.body.reason]).toEqual([400, 'too_short'])
      expect([long.status, long.body.reason]).toEqual([400, 'too_long'])
      expect([common.status, common.body.reason]).toEqual([400, 'common'])
      expect(JSON.stringify([short.body, long.body, common.body])).not.toContain('passwordpassword')
      expect(cookiePair(common, 'jalon_pending')).toBeNull()
      expect(await context.prisma.passwordCredential.count({ where: { userId } })).toBe(0)
      expect((await attempt('')).status).toBe(400)
      expect(
        (await csrfPost(server(), `/api/auth/invitations/${token}/password`).send({})).status,
      ).toBe(400)
    })

    it("enregistre une empreinte argon2id et laisse le compte invité jusqu'à l'activation", async () => {
      const { userId, id } = await withPassword()

      const credential = await context.prisma.passwordCredential.findUniqueOrThrow({
        where: { userId },
      })
      expect(credential.hash).toMatch(/^\$argon2id\$/)
      expect(credential.hash).not.toContain(PASSWORD)
      expect(await context.prisma.user.findUniqueOrThrow({ where: { id: userId } })).toMatchObject({
        status: 'invited',
      })
      expect(await context.invitations.findOpenById(id)).not.toBeNull()
    })

    it("une nouvelle saisie du mot de passe remplace l'état en attente précédent", async () => {
      const first = await withPassword()
      const again = await csrfPost(
        server(),
        `/api/auth/invitations/${first.token}/password`,
        first.cookie,
      ).send({
        password: `${PASSWORD} bis`,
      })

      expect(again.status).toBe(200)
      expect(
        (await csrfPost(server(), '/api/auth/enrollment/totp/start', first.cookie)).status,
      ).toBe(401)
      expect(
        (
          await csrfPost(
            server(),
            '/api/auth/enrollment/totp/start',
            cookiePair(again, 'jalon_pending')!,
          )
        ).status,
      ).toBe(200)
    })
  })

  describe('secrets au repos', () => {
    it('chiffre le secret TOTP et ne conserve que des empreintes des codes de secours', async () => {
      const { cookie, userId } = await withPassword()
      const { secret, codes } = await startAndConfirm(cookie)

      const totp = await context.prisma.totpCredential.findUniqueOrThrow({ where: { userId } })
      const stored = await context.prisma.recoveryCode.findMany({ where: { userId } })

      expect(totp.secretEncrypted.startsWith('v1.')).toBe(true)
      expect(totp.secretEncrypted).not.toContain(secret)
      expect(totp.confirmedAt).not.toBeNull()
      expect(stored).toHaveLength(10)
      for (const code of codes) {
        expect(stored.map((row) => row.hash)).toContain(hashToken(code.replaceAll('-', '')))
        expect(JSON.stringify(stored)).not.toContain(code)
      }
      expect(stored.every((row) => row.usedAt === null && /^[0-9a-f]{64}$/.test(row.hash))).toBe(
        true,
      )
    })
  })
})
