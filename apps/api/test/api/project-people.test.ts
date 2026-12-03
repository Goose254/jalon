import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@people.example.test'

type Listed = { id: string; displayName: string }

describe('projets : personnes désignables', () => {
  let context: AccountsContext
  let owner: Person
  let projectId: string

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  beforeEach(async () => {
    owner = await withInstanceRole(context, `owner${SUFFIX}`, 'project-creator')
    const created = await send(context, owner, 'post', '/api/projects', {
      key: 'PPA',
      name: 'Alpha',
    })
    projectId = created.body.id
  })

  afterEach(async () => {
    await purgePeople(context, SUFFIX, ['PPA'])
    await flushTestValkey(context.valkey.client)
  })

  const people = async (q?: string, who: Person = owner): Promise<Listed[]> => {
    const response = await send(
      context,
      who,
      'get',
      `/api/projects/${projectId}/people${q === undefined ? '' : `?q=${encodeURIComponent(q)}`}`,
    )
    expect(response.status).toBe(200)

    return response.body.people
  }
  const names = async (q?: string): Promise<string[]> =>
    (await people(q)).map((entry) => entry.displayName)
  const grant = (user: Person, slug: string): Promise<void> =>
    grantRole(context.prisma, { type: 'user', id: user.id }, slug, projectId)
  const named = async (
    name: string,
    status: 'active' | 'deactivated' = 'active',
  ): Promise<Person> => {
    const created = await person(context, `${name}${SUFFIX}`, status)
    await context.prisma.user.update({ where: { id: created.id }, data: { displayName: name } })

    return created
  }

  it('liste un accord direct et un accord par groupe, une seule fois, sans adresse', async () => {
    const direct = await named('Direct')
    const viaGroup = await named('Groupe')
    const both = await named('Les deux')
    await grant(direct, 'project-member')
    await grant(both, 'project-viewer')
    const group = await context.prisma.group.create({ data: { name: 'suite-people' } })
    await context.prisma.groupMember.createMany({
      data: [
        { groupId: group.id, userId: viaGroup.id },
        { groupId: group.id, userId: both.id },
      ],
    })
    await grantRole(context.prisma, { type: 'group', id: group.id }, 'project-member', projectId)

    const response = await send(context, owner, 'get', `/api/projects/${projectId}/people`)

    expect(response.status).toBe(200)
    expect(response.body.people).toEqual([
      { id: direct.id, displayName: 'Direct', avatar: { kind: 'initials' } },
      { id: viaGroup.id, displayName: 'Groupe', avatar: { kind: 'initials' } },
      { id: both.id, displayName: 'Les deux', avatar: { kind: 'initials' } },
      { id: owner.id, displayName: 'owner', avatar: { kind: 'initials' } },
    ])
    expect(response.text).not.toContain(SUFFIX)
  })

  it('exclut un compte désactivé, même par un groupe, et un accord sans project.read', async () => {
    const off = await named('Inactif', 'deactivated')
    const noRead = await named('Sans lecture')
    const reader = await named('Lecteur')
    await grant(off, 'project-member')
    await context.prisma.role.create({
      data: {
        slug: 'custom-people1',
        name: 'Suite sans lecture',
        scope: 'project',
        keys: ['issue.create'],
      },
    })
    await grant(noRead, 'custom-people1')
    const group = await context.prisma.group.create({ data: { name: 'suite-people2' } })
    await context.prisma.groupMember.create({ data: { groupId: group.id, userId: off.id } })
    await grantRole(context.prisma, { type: 'group', id: group.id }, 'project-viewer', projectId)
    await grant(reader, 'project-viewer')

    expect(await names()).toEqual(['Lecteur', 'owner'])
  })

  it('filtre sur le nom sans tenir compte de la casse ni des accents', async () => {
    const accented = await named('Étienne Dupré')
    const other = await named('Robert')
    await grant(accented, 'project-viewer')
    await grant(other, 'project-viewer')

    expect(await names('etienne')).toEqual(['Étienne Dupré'])
    expect(await names('DUPRE')).toEqual(['Étienne Dupré'])
    expect(await names('é')).toEqual(['Étienne Dupré', 'owner', 'Robert'])
    expect(await names('zzz')).toEqual([])
  })

  it('sert au plus 50 personnes, triées par nom', async () => {
    for (let index = 0; index < 55; index += 1) {
      await grant(await named(`Personne ${String(index).padStart(2, '0')}`), 'project-viewer')
    }

    const listed = await names()

    expect(listed).toHaveLength(50)
    expect(listed[0]).toBe('owner')
    expect(listed.slice(1)).toEqual(listed.slice(1).slice().sort())
  })

  it('est ouverte à un lecteur et cachée à qui ne lit pas le projet', async () => {
    const viewer = await named('Visiteur')
    const stranger = await named('Etranger')
    await grant(viewer, 'project-viewer')

    expect((await people(undefined, viewer)).length).toBe(2)
    const hidden = await send(context, stranger, 'get', `/api/projects/${projectId}/people`)
    expect(hidden.status).toBe(404)
  })

  it('ne liste que ce que la vérification du responsable accepte', async () => {
    const viaGroup = await named('Groupe')
    const noRead = await named('Sans lecture')
    const group = await context.prisma.group.create({ data: { name: 'suite-people3' } })
    await context.prisma.groupMember.create({ data: { groupId: group.id, userId: viaGroup.id } })
    await grantRole(context.prisma, { type: 'group', id: group.id }, 'project-viewer', projectId)
    const listed = (await people()).map((entry) => entry.id)

    const issueUrl = `/api/projects/${projectId}/issues`
    const types = await send(context, owner, 'get', `/api/projects/${projectId}/workflow`)
    const typeId = types.body.types[0].id
    const accepted = await send(context, owner, 'post', issueUrl, {
      typeId,
      title: 'Un',
      assigneeId: viaGroup.id,
    })
    const refused = await send(context, owner, 'post', issueUrl, {
      typeId,
      title: 'Deux',
      assigneeId: noRead.id,
    })

    expect(listed).toContain(viaGroup.id)
    expect(listed).not.toContain(noRead.id)
    expect([accepted.status, refused.status]).toEqual([201, 400])
  })
})
