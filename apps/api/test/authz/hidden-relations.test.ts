import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { seedWorld } from './world.js'
import type { World } from './world.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantSpaceRole } from '../support/authz.js'
import {
  NOT_FOUND,
  UNKNOWN,
  joinSpace,
  newPage,
  newSpace,
  purgeSpaces,
  restrict,
  user,
} from '../support/documents.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@hiddenrel.example.test'
const KEY = 'HRL'
const OTHER_KEY = 'HRM'

type Item = { id: string; note: string; target: { id: string; title: string } }

describe('liens, favoris et listes : rien ne trahit une page ou un dossier caché', () => {
  let context: AccountsContext
  let world: World
  let owner: Person
  let viewer: Person
  let member: Person
  let memberB: Person
  let grouped: Person
  let outsider: Person
  let instanceAdmin: Person
  let spaceId: string
  let otherSpaceId: string
  let groupId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedWorld(context)
    owner = await person(context, `owner${SUFFIX}`)
    viewer = await person(context, `viewer${SUFFIX}`)
    member = await person(context, `member${SUFFIX}`)
    memberB = await person(context, `memberb${SUFFIX}`)
    grouped = await person(context, `grouped${SUFFIX}`)
    outsider = await person(context, `outsider${SUFFIX}`)
    instanceAdmin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    spaceId = (await newSpace(context, KEY, owner)).id
    otherSpaceId = (await newSpace(context, OTHER_KEY, owner)).id
    for (const who of [viewer, member, memberB]) {
      await joinSpace(context, who, who === viewer ? 'space-viewer' : 'space-member', spaceId)
    }
    await joinSpace(context, member, 'space-member', otherSpaceId)
    const group = await context.prisma.group.create({ data: { name: 'suite-docs-rel-readers' } })
    groupId = group.id
    await context.prisma.groupMember.create({ data: { groupId, userId: grouped.id } })
    // L'administrateur de l'instance entre dans l'espace par un accord audité : les restrictions le cachent encore.
    await grantSpaceRole(
      context.prisma,
      { type: 'user', id: instanceAdmin.id },
      'space-admin',
      spaceId,
    )
    await context.valkey.client.incr('jalon:authz:version')
    await grantSpaceRole(context.prisma, { type: 'group', id: groupId }, 'space-member', spaceId)
  })

  afterAll(async () => {
    await purgeSpaces(context, [KEY, OTHER_KEY])
    await purgePeople(context, SUFFIX)
    await context.prisma.group.deleteMany({ where: { id: groupId } })
    await world.cleanup()
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  const relations = async (who: Person, pageId: string): Promise<Item[]> =>
    (await send(context, who, 'get', `/api/pages/${pageId}/relations`)).body.items
  const relate = (who: Person, from: string, to: string, note?: string) =>
    send(context, who, 'post', `/api/pages/${from}/relations`, {
      target: { kind: 'page', id: to },
      ...(note === undefined ? {} : { note }),
    })
  const favourites = async (who: Person): Promise<string[]> =>
    (await send(context, who, 'get', '/api/page-favourites')).body.items.map(
      (item: { id: string }) => item.id,
    )

  it('un lien entre deux pages est symétrique, unique par paire, et se lit des deux côtés', async () => {
    const a = await newPage(context, spaceId, 'A', null, owner)
    const b = await newPage(context, spaceId, 'B', null, owner)

    const added = await relate(member, a, b, 'voir aussi')
    expect(added.status).toBe(201)
    expect(added.body).toMatchObject({ note: 'voir aussi', target: { id: b, kind: 'page' } })
    expect((await relations(viewer, b)).map((item) => item.target.id)).toEqual([a])
    expect((await relations(viewer, a)).map((item) => item.target.id)).toEqual([b])

    for (const [from, to] of [
      [a, b],
      [b, a],
    ] as const) {
      const again = await relate(member, from, to)
      expect(again.status).toBe(409)
      expect(again.body.reason).toBe('relation_exists')
    }
    expect((await relate(member, a, a)).status).toBe(400)
    expect(await context.prisma.pageRelation.count({ where: { pageAId: { in: [a, b] } } })).toBe(1)

    // Le retrait se fait depuis l'un ou l'autre bout.
    const removed = await send(
      context,
      member,
      'delete',
      `/api/pages/${b}/relations/${added.body.id}`,
    )
    expect(removed.status).toBe(204)
    expect(await relations(viewer, a)).toEqual([])
  })

  it("l'ajout demande de modifier la source et de lire la cible ; une cible cachée répond comme une cible inconnue", async () => {
    const source = await newPage(context, spaceId, 'Source', null, owner)
    const target = await newPage(context, spaceId, 'Cible', null, owner)
    const hidden = await newPage(context, spaceId, 'Cible cachée', null, owner)
    await restrict(context, owner, hidden, 'view', [user(owner), user(member)])

    expect((await relate(viewer, source, target)).status).toBe(403)
    const unknown = await relate(memberB, source, UNKNOWN)
    const masked = await relate(memberB, source, hidden)
    expect([unknown.status, masked.status]).toEqual([404, 404])
    expect(masked.body).toEqual(unknown.body)
    expect(masked.body).toEqual(NOT_FOUND)
    expect((await relate(member, source, hidden)).status).toBe(201)
  })

  it("un lien dont l'autre bout est caché est absent, non compté et ne se retire pas, puis revient avec la lecture", async () => {
    const open = await newPage(context, spaceId, 'Ouverte', null, owner)
    const secret = await newPage(context, spaceId, 'Secrète', null, owner)
    const secretChild = await newPage(context, spaceId, 'Sous le secret', secret, owner)
    const visible = await newPage(context, spaceId, 'Visible', null, owner)
    const onSecret = await relate(owner, open, secretChild)
    await relate(owner, open, visible, 'ok')
    await restrict(context, owner, secret, 'view', [user(owner), user(member)])

    for (const who of [viewer, memberB, grouped, instanceAdmin]) {
      const seen = await relations(who, open)
      expect(
        seen.map((item) => item.target.id),
        who.email,
      ).toEqual([visible])
      expect(JSON.stringify(seen)).not.toContain('Sous le secret')
      if (who !== viewer) {
        const removal = await send(
          context,
          who,
          'delete',
          `/api/pages/${open}/relations/${onSecret.body.id}`,
        )
        expect([removal.status, removal.body], who.email).toEqual([404, NOT_FOUND])
      }
    }
    // Vu du côté caché, la page cachée elle-même répond 404.
    for (const who of [viewer, memberB, instanceAdmin, outsider]) {
      expect((await send(context, who, 'get', `/api/pages/${secretChild}/relations`)).status).toBe(
        404,
      )
    }
    // Un membre de la liste voit le lien, et le groupe y entre.
    expect((await relations(member, open)).map((item) => item.target.id).sort()).toEqual(
      [secretChild, visible].sort(),
    )
    await restrict(context, owner, secret, 'view', [
      user(owner),
      user(member),
      { type: 'group', id: groupId },
    ])
    expect((await relations(grouped, open)).map((item) => item.target.id)).toContain(secretChild)
  })

  it('un lien vers une page archivée est caché, et supprimer la page retire ses liens', async () => {
    const a = await newPage(context, spaceId, 'Avec lien', null, owner)
    const b = await newPage(context, spaceId, 'Archivée', null, owner)
    const c = await newPage(context, spaceId, 'Supprimée', null, owner)
    await relate(owner, a, b)
    await relate(owner, a, c)
    await send(context, owner, 'post', `/api/pages/${b}/archive`, {})
    expect((await relations(owner, a)).map((item) => item.target.id)).toEqual([c])
    await send(context, owner, 'post', `/api/pages/${b}/restore`, {})
    expect((await relations(owner, a)).length).toBe(2)

    await context.prisma.page.delete({ where: { id: c } })
    expect((await relations(owner, a)).map((item) => item.target.id)).toEqual([b])
    expect(await context.prisma.pageRelation.count({ where: { pageBId: c } })).toBe(0)
  })

  it('les liens traversent les espaces, et une cible hors de la lecture du compte reste cachée', async () => {
    const here = await newPage(context, spaceId, 'Ici', null, owner)
    const there = await newPage(context, otherSpaceId, 'Là-bas', null, owner)

    expect((await relate(member, here, there)).status).toBe(201)
    expect((await relations(member, here)).map((item) => item.target.id)).toEqual([there])
    // memberB ne lit pas l'autre espace : le lien est absent pour lui.
    expect(await relations(memberB, here)).toEqual([])
    expect((await relate(memberB, here, UNKNOWN)).status).toBe(404)
    const masked = await relate(
      memberB,
      await newPage(context, spaceId, 'Mienne', null, owner),
      there,
    )
    expect(masked.status).toBe(404)
    expect(masked.body).toEqual(NOT_FOUND)
  })

  it('un lien vers un ticket exige de lire le projet ; un ticket illisible répond 404 et reste absent', async () => {
    const page = await newPage(context, spaceId, 'Page et ticket', null, owner)
    const issue = await context.prisma.issue.findFirstOrThrow({
      where: { projectId: world.projectA.id },
      select: { id: true, number: true },
    })
    const key = `MXA-${issue.number}`
    const link = (who: Person, k: string) =>
      send(context, who, 'post', `/api/pages/${page}/relations`, {
        target: { kind: 'issue', key: k },
      })

    expect((await link(member, key)).status).toBe(404)
    expect((await link(member, 'ZZZ-1')).status).toBe(404)
    await joinProjectReader(member)
    const made = await link(member, key)
    expect(made.status).toBe(201)
    expect(made.body.target).toMatchObject({ kind: 'issue', key })
    expect((await relations(memberB, page)).length).toBe(0)
    expect((await relations(member, page)).length).toBe(1)
    expect(
      (await send(context, memberB, 'delete', `/api/pages/${page}/relations/${made.body.id}`))
        .status,
    ).toBe(404)
    expect((await link(member, key)).status).toBe(409)
  })

  const joinProjectReader = async (who: Person): Promise<void> => {
    const role = await context.prisma.role.findFirstOrThrow({ where: { slug: 'project-viewer' } })
    await context.prisma.roleBinding.create({
      data: {
        principalType: 'user',
        principalId: who.id,
        roleId: role.id,
        scopeType: 'project',
        scopeId: world.projectA.id,
      },
    })
    await context.valkey.client.incr('jalon:authz:version')
  }

  it('les favoris disparaissent sans erreur quand la page devient cachée, et reviennent avec la lecture', async () => {
    const visible = await newPage(context, spaceId, 'Favori visible', null, owner)
    const folder = (
      await send(context, owner, 'post', `/api/spaces/${spaceId}/pages`, {
        title: 'Dossier favori',
        kind: 'folder',
      })
    ).body as { id: string }
    const later = await newPage(context, spaceId, 'Favori caché', null, owner)
    for (const id of [visible, folder.id, later]) {
      expect((await send(context, memberB, 'put', `/api/pages/${id}/favourite`)).status).toBe(204)
    }
    expect(await favourites(memberB)).toEqual(expect.arrayContaining([visible, folder.id, later]))

    await restrict(context, owner, folder.id, 'view', [user(owner)])
    await restrict(context, owner, later, 'view', [user(owner), user(member)])
    const after = await send(context, memberB, 'get', '/api/page-favourites')
    expect(after.status).toBe(200)
    expect(after.body.items.map((item: { id: string }) => item.id)).toContain(visible)
    expect(JSON.stringify(after.body)).not.toContain('Dossier favori')
    expect(JSON.stringify(after.body)).not.toContain('Favori caché')

    // Une page cachée ne se met pas en favori, et ne se retire pas : même 404 qu'une page inconnue.
    const hiddenAdd = await send(context, memberB, 'put', `/api/pages/${later}/favourite`)
    const unknownAdd = await send(context, memberB, 'put', `/api/pages/${UNKNOWN}/favourite`)
    expect([hiddenAdd.status, hiddenAdd.body]).toEqual([404, unknownAdd.body])
    expect(await favourites(outsider)).toEqual([])
    expect(await favourites(member)).not.toContain(folder.id)

    await context.prisma.pageFavourite.deleteMany({ where: { userId: member.id } })
    await restrict(context, owner, later, 'view', [user(owner), user(member), user(memberB)])
    expect(await favourites(memberB)).toContain(later)
    expect((await send(context, memberB, 'delete', `/api/pages/${later}/favourite`)).status).toBe(
      204,
    )
    expect(await favourites(memberB)).not.toContain(later)
  })

  it("la liste d'un dossier ne montre ni titre ni icône d'un enfant caché, et un dossier caché répond 404", async () => {
    const folderId = (
      await send(context, owner, 'post', `/api/spaces/${spaceId}/pages`, {
        title: 'Dossier à liste',
        kind: 'folder',
      })
    ).body.id as string
    const shown = await send(context, owner, 'post', `/api/spaces/${spaceId}/pages`, {
      title: 'Montrée',
      parentId: folderId,
      icon: 'book',
    })
    const hidden = await send(context, owner, 'post', `/api/spaces/${spaceId}/pages`, {
      title: 'Cachée avec icône',
      parentId: folderId,
      icon: 'shield',
      kind: 'folder',
    })
    await restrict(context, owner, hidden.body.id, 'view', [user(owner), user(member)])

    const ids = async (who: Person): Promise<string[]> =>
      (await send(context, who, 'get', `/api/pages/${folderId}/listing`)).body.items.map(
        (item: { id: string }) => item.id,
      )
    for (const who of [viewer, memberB, grouped, instanceAdmin]) {
      expect(await ids(who), who.email).toEqual([shown.body.id])
    }
    expect(await ids(member)).toEqual([shown.body.id, hidden.body.id])

    await restrict(context, owner, folderId, 'view', [user(owner), user(member)])
    for (const who of [viewer, memberB, grouped, instanceAdmin, outsider]) {
      const response = await send(context, who, 'get', `/api/pages/${folderId}/listing`)
      expect([response.status, response.body], who.email).toEqual([404, NOT_FOUND])
    }
    const root = await send(context, memberB, 'get', `/api/spaces/${spaceId}/listing`)
    expect(JSON.stringify(root.body)).not.toContain('Dossier à liste')
    const tree = await send(context, memberB, 'get', `/api/spaces/${spaceId}/pages`)
    expect(JSON.stringify(tree.body)).not.toContain('Dossier à liste')
    expect(JSON.stringify(tree.body)).not.toContain('Cachée avec icône')
    expect((await send(context, member, 'get', `/api/pages/${folderId}/listing`)).status).toBe(200)
  })
})
