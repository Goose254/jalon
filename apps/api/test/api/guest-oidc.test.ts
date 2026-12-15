import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { setInstanceGuests } from '../support/guests.js'
import {
  cleanOidcData,
  closeOidcApp,
  createOidcApp,
  oidcIdentity,
  redirectPath,
  signInWithProvider,
} from '../support/oidc.js'
import type { OidcContext } from '../support/oidc.js'

describe('connexion par le fournisseur : jamais pour un invité', () => {
  let context: OidcContext

  beforeAll(async () => {
    context = await createOidcApp()
  })

  afterAll(async () => {
    await closeOidcApp(context)
  })

  afterEach(async () => {
    await setInstanceGuests(context, null)
    await cleanOidcData(context)
  })

  it("traite l'adresse d'un invité comme celle d'une personne : ni rattachement, ni session, même réponse", async () => {
    await setInstanceGuests(context, true)
    const guest = await context.prisma.user.create({
      data: {
        email: 'invite-oidc@example.test',
        displayName: 'Invité',
        kind: 'guest',
        status: 'active',
      },
    })
    await context.prisma.user.create({
      data: { email: 'personne-oidc@example.test', displayName: 'Personne', status: 'active' },
    })

    const asGuest = await signInWithProvider(context, {
      identity: oidcIdentity('7001', 'INVITE-OIDC@example.test'),
    })
    const asPerson = await signInWithProvider(context, {
      identity: oidcIdentity('7003', 'personne-oidc@example.test'),
    })

    expect(asGuest.session).toBeNull()
    expect(redirectPath(asGuest.callback)).not.toBe('/')
    // Du dehors, rien ne distingue l'adresse d'un invité de celle d'une personne.
    expect(redirectPath(asGuest.callback)).toBe(redirectPath(asPerson.callback))
    expect(asGuest.callback.status).toBe(asPerson.callback.status)
    expect(await context.prisma.externalIdentity.count({ where: { userId: guest.id } })).toBe(0)
  })

  it("n'admet pas un invité même par une identité externe déjà rattachée", async () => {
    await setInstanceGuests(context, true)
    const guest = await context.prisma.user.create({
      data: {
        email: 'invite-lie@example.test',
        displayName: 'Invité',
        kind: 'guest',
        status: 'active',
      },
    })
    await context.prisma.externalIdentity.create({
      data: { userId: guest.id, provider: 'gitlab', subject: '7002', username: 'lie' },
    })

    const journey = await signInWithProvider(context, {
      identity: oidcIdentity('7002', 'invite-lie@example.test'),
    })

    expect(journey.session).toBeNull()
    expect(redirectPath(journey.callback)).not.toBe('/')
  })
})
