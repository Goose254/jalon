import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { call, signedIn } from '../support/admin.js'
import { grantRole } from '../support/authz.js'
import {
  cleanOidcData,
  closeOidcApp,
  createOidcApp,
  oidcIdentity,
  redirectPath,
  signInMethodOf,
  signInWithProvider,
} from '../support/oidc.js'
import type { OidcContext } from '../support/oidc.js'

const ROLE = 'gestion-des-comptes-seule'

describe("demandes d'accès : rattachement à un compte existant", () => {
  let context: OidcContext

  beforeAll(async () => {
    context = await createOidcApp()
  })

  afterAll(async () => {
    await closeOidcApp(context)
  })

  beforeEach(() => {
    context.provider.fault = null
  })

  afterEach(async () => {
    await context.prisma.roleBinding.deleteMany({ where: { role: { slug: ROLE } } })
    await context.prisma.role.deleteMany({ where: { slug: ROLE } })
    await cleanOidcData(context)
  })

  /** Demande en attente née d'une vraie connexion par le fournisseur. */
  const requestFor = async (sub: string, email: string): Promise<string> => {
    await signInWithProvider(context, { identity: oidcIdentity(sub, email) })

    return (await context.prisma.accessRequest.findFirstOrThrow({ where: { subject: sub } })).id
  }

  const approve = (admin: { session: string }, id: string): ReturnType<typeof call> =>
    call(context, 'post', `/api/admin/access-requests/${id}/approve`, admin.session)

  const identitiesOf = (userId: string): Promise<number> =>
    context.prisma.externalIdentity.count({ where: { userId } })

  const stillPending = async (id: string): Promise<boolean> =>
    (await context.prisma.accessRequest.findUniqueOrThrow({ where: { id } })).status === 'pending'

  it("la liste dit quel compte porte l'adresse d'une demande en attente, et rien pour une adresse libre", async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    const person = await signedIn(context, 'existant@example.test')
    await requestFor('6001', 'EXISTANT@example.test')
    await requestFor('6002', 'libre@example.test')

    const list = await call(context, 'get', '/api/admin/access-requests', admin.session)

    const bySubject = (email: string): Record<string, unknown> =>
      list.body.requests.find((entry: { email: string }) => entry.email === email)
    expect(bySubject('existant@example.test')['existingAccount']).toEqual({
      id: person.userId,
      displayName: 'Camille Test',
      status: 'active',
      linkable: true,
    })
    expect(bySubject('libre@example.test')['existingAccount']).toBeNull()
  })

  it("l'approbation rattache l'identité au compte existant, journalise linkedTo et ouvre la connexion suivante", async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    const person = await signedIn(context, 'existant@example.test')
    const id = await requestFor('6010', 'existant@example.test')

    const response = await approve(admin, id)
    const later = await signInWithProvider(context)

    expect(response.status).toBe(200)
    expect(response.body.status).toBe('approved')
    expect(await identitiesOf(person.userId)).toBe(1)
    expect(await context.prisma.user.count({ where: { email: 'existant@example.test' } })).toBe(1)
    const event = await context.prisma.auditEvent.findFirstOrThrow({
      where: { action: 'access_request.approve', targetId: id },
    })
    expect(event.data).toEqual({ userId: person.userId, linkedTo: person.userId })
    expect(redirectPath(later.callback)).toBe('/')
    expect(await signInMethodOf(context, later.session!)).toBe('gitlab')
  })

  it('une demande sans compte à cette adresse se comporte comme avant : un compte est créé', async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    const id = await requestFor('6011', 'nouveau@example.test')

    const response = await approve(admin, id)

    expect(response.status).toBe(200)
    const created = await context.prisma.user.findUniqueOrThrow({
      where: { email: 'nouveau@example.test' },
    })
    expect(
      (
        await context.prisma.auditEvent.findFirstOrThrow({
          where: { action: 'access_request.approve', targetId: id },
        })
      ).data,
    ).toEqual({ userId: created.id, linkedTo: null })
  })

  describe('refusés sans rien changer (409)', () => {
    it('un compte de service', async () => {
      const admin = await signedIn(context, 'admin@example.test', true)
      const service = await context.prisma.user.create({
        data: {
          email: 'service@example.test',
          displayName: 'Service',
          status: 'active',
          kind: 'service_account',
        },
      })
      const id = await requestFor('6020', 'service@example.test')

      const response = await approve(admin, id)

      expect(response.status).toBe(409)
      expect(await identitiesOf(service.id)).toBe(0)
      expect(await stillPending(id)).toBe(true)
    })

    it('un compte désactivé', async () => {
      const admin = await signedIn(context, 'admin@example.test', true)
      const person = await signedIn(context, 'desactive@example.test')
      const id = await requestFor('6021', 'desactive@example.test')
      await context.prisma.user.update({
        where: { id: person.userId },
        data: { status: 'deactivated' },
      })

      const response = await approve(admin, id)

      expect(response.status).toBe(409)
      expect(await identitiesOf(person.userId)).toBe(0)
      expect(await stillPending(id)).toBe(true)
    })

    it('un compte qui a déjà une identité chez ce fournisseur', async () => {
      const admin = await signedIn(context, 'admin@example.test', true)
      const person = await signedIn(context, 'deja@example.test')
      const id = await requestFor('6022', 'deja@example.test')
      await context.prisma.externalIdentity.create({
        data: { userId: person.userId, provider: 'gitlab', subject: '6999', username: 'deja' },
      })

      const response = await approve(admin, id)

      expect(response.status).toBe(409)
      expect(await identitiesOf(person.userId)).toBe(1)
      expect(await stillPending(id)).toBe(true)
    })
  })

  describe("compte administrateur de l'instance", () => {
    /** Détenteur de la seule clé de gestion des comptes : il n'a pas toutes les clés d'instance. */
    const usersManager = async (): ReturnType<typeof signedIn> => {
      const manager = await signedIn(context, 'gestionnaire@example.test')
      await context.prisma.role.create({
        data: {
          slug: ROLE,
          name: 'Comptes seuls',
          scope: 'instance',
          keys: ['instance.users.manage'],
        },
      })
      await grantRole(context.prisma, { type: 'user', id: manager.userId }, ROLE)

      return manager
    }

    it("refuse (403) à qui ne tient pas toutes les clés d'instance, sans rien rattacher", async () => {
      const target = await signedIn(context, 'chef@example.test', true)
      const manager = await usersManager()
      const id = await requestFor('6030', 'chef@example.test')

      const response = await approve(manager, id)

      expect(response.status).toBe(403)
      expect(await identitiesOf(target.userId)).toBe(0)
      expect(await stillPending(id)).toBe(true)
    })

    it("accepte quand l'approbateur tient toutes les clés d'instance", async () => {
      const admin = await signedIn(context, 'admin@example.test', true)
      const target = await signedIn(context, 'chef@example.test', true)
      const id = await requestFor('6031', 'chef@example.test')

      const response = await approve(admin, id)

      expect(response.status).toBe(200)
      expect(await identitiesOf(target.userId)).toBe(1)
    })

    it('un compte ordinaire reste rattachable par le détenteur de la seule clé de gestion', async () => {
      const manager = await usersManager()
      const person = await signedIn(context, 'ordinaire@example.test')
      const id = await requestFor('6032', 'ordinaire@example.test')

      const response = await approve(manager, id)

      expect(response.status).toBe(200)
      expect(await identitiesOf(person.userId)).toBe(1)
    })
  })
})
