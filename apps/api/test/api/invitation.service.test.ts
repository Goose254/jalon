import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { hashToken } from '../../src/crypto/token.js'
import { InvitationError } from '../../src/identity/invitation.service.js'
import { createAccountsApp, tokenOfLink } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { directAdminGrants } from '../support/authz.js'
import { flushTestValkey } from '../support/valkey-test.js'

const EMAIL = 'invitation-service@example.test'

describe('InvitationService', () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await context.prisma.user.deleteMany({ where: { email: EMAIL } })
    context.mail.sent.length = 0
    context.mail.failing = false
    await flushTestValkey(context.valkey.client)
  })

  it("crée un compte invité, un lien et ne conserve que l'empreinte du jeton", async () => {
    const issued = await context.invitations.create({ email: ` ${EMAIL.toUpperCase()} ` })
    const token = tokenOfLink(issued.link)

    expect(issued.link).toBe(`http://localhost:5180/invitation/${token}`)
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const user = await context.prisma.user.findUniqueOrThrow({ where: { email: EMAIL } })
    expect(user.status).toBe('invited')
    expect(await directAdminGrants(context.prisma, user.id)).toBe(0)
    const row = await context.prisma.invitation.findUniqueOrThrow({ where: { id: issued.id } })
    expect(row.tokenHash).toBe(hashToken(token))
    expect(JSON.stringify(row)).not.toContain(token)
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBeGreaterThan(71.9 * 3600_000)
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBeLessThanOrEqual(72 * 3600_000)
  })

  it('envoie un courriel en français qui contient le lien', async () => {
    const issued = await context.invitations.create({ email: EMAIL })

    expect(issued.mailSent).toBe(true)
    expect(context.mail.sent).toHaveLength(1)
    expect(context.mail.sent[0]).toMatchObject({ to: EMAIL, from: 'Jalon <jalon@localhost>' })
    expect(context.mail.sent[0]?.subject).toBe('Invitation à rejoindre Jalon')
    expect(context.mail.sent[0]?.text).toContain(issued.link)
  })

  it("n'échoue pas quand le courrier échoue : le lien est quand même renvoyé", async () => {
    context.mail.failing = true

    const issued = await context.invitations.create({ email: EMAIL })

    expect(issued.mailSent).toBe(false)
    expect(issued.link).toContain('/invitation/')
    expect(await context.invitations.findOpenByToken(tokenOfLink(issued.link))).not.toBeNull()
  })

  it("réutilise le compte invité et révoque l'invitation précédente", async () => {
    const first = await context.invitations.create({ email: EMAIL })
    const second = await context.invitations.create({ email: EMAIL })

    expect(second.userId).toBe(first.userId)
    expect(await context.prisma.user.count({ where: { email: EMAIL } })).toBe(1)
    expect(await context.invitations.findOpenByToken(tokenOfLink(first.link))).toBeNull()
    expect(await context.invitations.findOpenByToken(tokenOfLink(second.link))).not.toBeNull()
  })

  it('refuse une adresse invalide et un compte déjà actif ou désactivé', async () => {
    await expect(context.invitations.create({ email: 'pas une adresse' })).rejects.toMatchObject({
      reason: 'email_invalid',
    })
    const issued = await context.invitations.create({ email: EMAIL })
    for (const status of ['active', 'deactivated'] as const) {
      await context.prisma.user.update({ where: { id: issued.userId }, data: { status } })
      await expect(context.invitations.create({ email: EMAIL })).rejects.toBeInstanceOf(
        InvitationError,
      )
    }
  })

  it('traite pareil un jeton inconnu, mal formé, expiré, révoqué ou déjà utilisé', async () => {
    const issued = await context.invitations.create({ email: EMAIL })
    const token = tokenOfLink(issued.link)
    const open = await context.invitations.findOpenByToken(token)
    expect(open).toMatchObject({ email: EMAIL, purpose: 'invite', grantsAdmin: false })

    expect(await context.invitations.findOpenByToken('x'.repeat(43))).toBeNull()
    expect(await context.invitations.findOpenByToken('court')).toBeNull()
    expect(
      await context.invitations.findOpenByToken(token, new Date(Date.now() + 73 * 3600_000)),
    ).toBeNull()

    expect(await context.invitations.revoke(issued.id, null)).toBe(true)
    expect(await context.invitations.revoke(issued.id, null)).toBe(false)
    expect(await context.invitations.findOpenByToken(token)).toBeNull()
  })

  it("est à usage unique : l'acceptation active le compte et la seconde échoue", async () => {
    const issued = await context.invitations.create({ email: EMAIL, grantsAdmin: true })
    const open = (await context.invitations.findOpenByToken(tokenOfLink(issued.link)))!

    const results = await Promise.all([
      context.invitations.accept(open),
      context.invitations.accept(open),
    ])

    expect(results.filter(Boolean)).toHaveLength(1)
    const user = await context.prisma.user.findUniqueOrThrow({ where: { email: EMAIL } })
    expect(user.status).toBe('active')
    expect(await directAdminGrants(context.prisma, user.id)).toBe(1)
    expect(await context.invitations.findOpenByToken(tokenOfLink(issued.link))).toBeNull()
    expect(await context.invitations.findOpenById(issued.id)).toBeNull()
  })

  it("n'accepte pas une invitation expirée, même lue avant l'échéance", async () => {
    const issued = await context.invitations.create({ email: EMAIL })
    const open = (await context.invitations.findOpenByToken(tokenOfLink(issued.link)))!
    await context.prisma.invitation.update({
      where: { id: issued.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    })

    expect(await context.invitations.accept(open)).toBe(false)
    expect(await context.prisma.user.findUniqueOrThrow({ where: { email: EMAIL } })).toMatchObject({
      status: 'invited',
    })
  })

  it("écrit un événement d'audit sans le jeton", async () => {
    const issued = await context.invitations.create({ email: EMAIL })

    const events = await context.prisma.auditEvent.findMany({ where: { targetId: issued.id } })

    expect(events.map((event) => event.action)).toEqual(['invitation.create'])
    expect(JSON.stringify(events)).not.toContain(tokenOfLink(issued.link))
  })
})
