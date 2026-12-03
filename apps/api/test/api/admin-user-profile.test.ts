import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { SessionService } from '../../src/session/session.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@admin-profile.example.test'

describe("administration : prénom, nom, intitulé et adresse d'une personne", () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgePeople(context, SUFFIX)
    await context.prisma.role.deleteMany({ where: { slug: 'custom-helpdesk-profile' } })
    await flushTestValkey(context.valkey.client)
  })

  const helpdesk = async (): Promise<Person> => {
    const role = await context.prisma.role.create({
      data: {
        slug: 'custom-helpdesk-profile',
        name: 'Suite assistance profil',
        scope: 'instance',
        keys: ['instance.users.manage'],
      },
    })
    const who = await person(context, `desk${SUFFIX}`)
    await grantRole(context.prisma, { type: 'user', id: who.id }, role.slug)

    return who
  }

  const edit = (who: Person, id: string, body: object) =>
    send(context, who, 'patch', `/api/admin/users/${id}/profile`, body)

  it("montre prénom, nom et intitulé dans la liste et le détail, et les change avec un nouveau nom d'affichage", async () => {
    const desk = await helpdesk()
    const target = await person(context, `target${SUFFIX}`)

    const changed = await edit(desk, target.id, {
      firstName: 'Léa',
      lastName: 'Roy',
      jobTitle: 'Comptable',
    })
    const detail = await send(context, desk, 'get', `/api/admin/users/${target.id}`)

    expect(changed.status).toBe(200)
    expect(changed.body).toMatchObject({
      firstName: 'Léa',
      lastName: 'Roy',
      jobTitle: 'Comptable',
      displayName: 'Léa Roy',
    })
    expect(detail.body.user).toMatchObject({
      firstName: 'Léa',
      lastName: 'Roy',
      jobTitle: 'Comptable',
    })
    const audit = await context.prisma.auditEvent.findFirst({
      where: { action: 'user.profile_change', targetId: target.id },
    })
    expect(audit).toMatchObject({ actorId: desk.id })
    expect(audit?.data).toMatchObject({ fields: 'firstName,jobTitle,lastName' })
  })

  it("garde le nom choisi par la personne quand l'administrateur corrige le prénom", async () => {
    const desk = await helpdesk()
    const target = await person(context, `chosen${SUFFIX}`)
    await context.prisma.user.update({
      where: { id: target.id },
      data: { preferredName: 'Surnom', displayName: 'Surnom' },
    })

    const changed = await edit(desk, target.id, { firstName: 'Prénom' })

    expect(changed.body).toMatchObject({ firstName: 'Prénom', displayName: 'Surnom' })
  })

  it("change l'adresse, ferme les sessions de la personne et refuse une adresse prise (409)", async () => {
    const desk = await helpdesk()
    const target = await person(context, `moving${SUFFIX}`)
    await person(context, `occupied${SUFFIX}`)
    const sessions = context.app.get(SessionService)
    const before = await sessions.list(target.id)

    const taken = await edit(desk, target.id, { email: `occupied${SUFFIX}` })
    const moved = await edit(desk, target.id, { email: `NEW-ADDRESS${SUFFIX}` })

    expect(before).toHaveLength(1)
    expect(taken.status).toBe(409)
    expect(moved.status).toBe(200)
    expect(moved.body.email).toBe(`new-address${SUFFIX}`)
    expect(await sessions.list(target.id)).toHaveLength(0)
  })

  it.each([
    ['un corps vide', {}],
    ['un prénom vide', { firstName: '' }],
    ['un contrôle bidirectionnel', { lastName: 'A‮B' }],
    ['un intitulé trop long', { jobTitle: 'a'.repeat(81) }],
    ['une adresse invalide', { email: 'pas-une-adresse' }],
    ['un champ inconnu', { isInstanceAdmin: true }],
  ])('refuse %s (400)', async (_label, body) => {
    const desk = await helpdesk()
    const target = await person(context, `bad${SUFFIX}`)

    expect((await edit(desk, target.id, body)).status).toBe(400)
  })

  describe("comptes d'administrateur", () => {
    it("un administrateur ne se touche que par qui tient toutes les clés d'instance, adresse comprise", async () => {
      const desk = await helpdesk()
      const admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
      const owner = await withInstanceRole(context, `owner${SUFFIX}`, 'instance-admin')

      const refusedName = await edit(desk, admin.id, { firstName: 'Intrus' })
      const refusedEmail = await edit(desk, admin.id, { email: `hijack${SUFFIX}` })
      const allowed = await edit(owner, admin.id, { firstName: 'Légitime' })

      expect([refusedName.status, refusedEmail.status]).toEqual([403, 403])
      expect(allowed.status).toBe(200)
      expect((await context.prisma.user.findUniqueOrThrow({ where: { id: admin.id } })).email).toBe(
        `admin${SUFFIX}`,
      )
    })

    it("sans la clé de gestion des comptes, ou sans session, rien n'est permis ; un compte inconnu est 404", async () => {
      const plain = await person(context, `plain${SUFFIX}`)
      const desk = await helpdesk()
      const target = await person(context, `victim${SUFFIX}`)

      const forbidden = await edit(plain, target.id, { firstName: 'Non' })
      const missing = await edit(desk, '00000000-0000-7000-8000-000000000009', { firstName: 'Non' })

      expect(forbidden.status).toBe(403)
      expect(missing.status).toBe(404)
      expect(
        (await context.prisma.user.findUniqueOrThrow({ where: { id: target.id } })).firstName,
      ).toBe('')
    })
  })
})
