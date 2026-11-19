import { emptyDocument } from '@jalon/editor'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { PageArchiveService } from '../../src/pages/page-archive.service.js'
import { PageReadRepo } from '../../src/pages/page-read.repo.js'
import { rankBetween } from '../../src/planning/rank/rank-key.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { UNKNOWN, idsOf, joinSpace, newPage, newSpace, purgeSpaces } from '../support/documents.js'
import { person, purgePeople, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { countingClient } from '../support/query-count.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@pages.example.test'
const KEYS = ['PGA', 'PGB']

describe('pages : arbre, création, titre, déplacement, archivage', () => {
  let context: AccountsContext
  let owner: Person
  let member: Person
  let viewer: Person
  let spaceId: string
  let otherSpaceId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    owner = await person(context, `owner${SUFFIX}`)
    member = await person(context, `member${SUFFIX}`)
    viewer = await person(context, `viewer${SUFFIX}`)
    spaceId = (await newSpace(context, 'PGA', owner)).id
    otherSpaceId = (await newSpace(context, 'PGB', owner)).id
    await joinSpace(context, member, 'space-member', spaceId)
    await joinSpace(context, viewer, 'space-viewer', spaceId)
  })

  afterAll(async () => {
    await purgeSpaces(context, KEYS)
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  /** Un espace vide pour chaque test qui compte les pages. */
  const freshSpace = async (key: string): Promise<string> => {
    await purgeSpaces(context, [key])

    return (await newSpace(context, key, owner)).id
  }

  const create = (who: Person, body: object, space = spaceId) =>
    send(context, who, 'post', `/api/spaces/${space}/pages`, body)

  const rootTitles = async (space: string): Promise<string[]> =>
    (await send(context, owner, 'get', `/api/spaces/${space}/root-pages`)).body.pages.map(
      (page: { title: string }) => page.title,
    )

  it("crée une page vide, avec son espace, son chemin et les clés de l'appelant", async () => {
    const space = await freshSpace('PGC')
    await joinSpace(context, member, 'space-member', space)
    const root = await create(owner, { title: '  Accueil  ' }, space)
    const child = await create(member, { title: 'Guide', parentId: root.body.id }, space)

    expect(root.status).toBe(201)
    expect(root.body).toMatchObject({
      spaceId: space,
      spaceKey: 'PGC',
      parentId: null,
      title: 'Accueil',
      content: emptyDocument(),
      author: { id: owner.id },
      lastEditor: { id: owner.id },
      archivedAt: null,
      viewRestricted: false,
      editRestricted: false,
      ancestors: [],
    })
    expect(root.body.permissions).toContain('page.restrict')
    expect(child.status).toBe(201)
    expect(child.body).toMatchObject({ parentId: root.body.id, author: { id: member.id } })
    expect(child.body.ancestors).toEqual([
      { id: root.body.id, title: 'Accueil', kind: 'page', icon: null, iconColor: null },
    ])
    expect(child.body.permissions).not.toContain('page.restrict')
    await purgeSpaces(context, ['PGC'])
  })

  it("la création refuse un titre vide, deux places, un parent d'un autre espace, archivé ou inconnu, et un lecteur", async () => {
    const parent = await newPage(context, spaceId, 'Parent', null, owner)
    const foreign = await newPage(context, otherSpaceId, 'Etrangere', null, owner)
    const archived = await newPage(context, spaceId, 'Archivee', null, owner)
    await send(context, owner, 'post', `/api/pages/${archived}/archive`, {})
    const anchor = await newPage(context, spaceId, 'Repere', null, owner)

    const results = [
      await create(owner, { title: '   ' }),
      await create(owner, { title: 'X', at: 'top', after: anchor }),
      await create(owner, { title: 'X', parentId: foreign }),
      await create(owner, { title: 'X', parentId: archived }),
      await create(owner, { title: 'X', parentId: UNKNOWN }),
      await create(owner, { title: 'X', before: UNKNOWN }),
      await create(owner, { title: 'X', before: foreign }),
      await create(viewer, { title: 'X', parentId: parent }),
      await create(owner, { title: 'X', extra: true }),
    ]

    expect(results.map((response) => response.status)).toEqual([
      400, 400, 400, 404, 404, 404, 400, 403, 400,
    ])
  })

  it('place les pages parmi leurs sœurs : en dernier par défaut, en tête, avant ou après un repère', async () => {
    const space = await freshSpace('PGC')
    const a = (await create(owner, { title: 'A' }, space)).body.id
    const b = (await create(owner, { title: 'B' }, space)).body.id
    await create(owner, { title: 'C', at: 'top' }, space)
    await create(owner, { title: 'D', before: b }, space)
    await create(owner, { title: 'E', after: a }, space)

    expect(await rootTitles(space)).toEqual(['C', 'A', 'E', 'D', 'B'])
    await purgeSpaces(context, ['PGC'])
  })

  it('renomme : 200 avec la page, 400 pour un titre vide, 403 pour un lecteur, 404 pour une page archivée', async () => {
    const id = await newPage(context, spaceId, 'Ancien', null, owner)

    const renamed = await send(context, member, 'patch', `/api/pages/${id}`, { title: 'Nouveau' })
    const empty = await send(context, member, 'patch', `/api/pages/${id}`, { title: '' })
    const forbidden = await send(context, viewer, 'patch', `/api/pages/${id}`, { title: 'X' })
    await send(context, owner, 'post', `/api/pages/${id}/archive`, {})
    const gone = await send(context, member, 'patch', `/api/pages/${id}`, { title: 'X' })

    expect(renamed.status).toBe(200)
    expect(renamed.body).toMatchObject({ title: 'Nouveau', lastEditor: { id: member.id } })
    expect([empty.status, forbidden.status, gone.status]).toEqual([400, 403, 404])
  })

  it("l'arbre est plat, par profondeur puis rang, avec les enfants indiqués", async () => {
    const space = await freshSpace('PGC')
    const root = (await create(owner, { title: 'Racine' }, space)).body.id
    const second = (await create(owner, { title: 'Racine 2' }, space)).body.id
    const child = (await create(owner, { title: 'Enfant', parentId: root }, space)).body.id
    await create(owner, { title: 'Petit-enfant', parentId: child }, space)

    const tree = await send(context, viewer, 'get', `/api/spaces/${space}/pages`)
    await joinSpace(context, viewer, 'space-viewer', space)
    const asViewer = await send(context, viewer, 'get', `/api/spaces/${space}/pages`)
    const children = await send(context, owner, 'get', `/api/pages/${root}/children`)
    const roots = await send(context, owner, 'get', `/api/spaces/${space}/root-pages`)

    expect(tree.status).toBe(404)
    expect(asViewer.body.truncated).toBe(false)
    expect(asViewer.body.pages.map((page: { title: string }) => page.title)).toEqual([
      'Racine',
      'Racine 2',
      'Enfant',
      'Petit-enfant',
    ])
    expect(asViewer.body.pages[0]).toEqual({
      id: root,
      parentId: null,
      title: 'Racine',
      kind: 'page',
      icon: null,
      iconColor: null,
      rank: expect.any(String),
      viewRestricted: false,
      editRestricted: false,
    })
    expect(children.body.pages).toEqual([expect.objectContaining({ id: child, hasChildren: true })])
    expect(
      roots.body.pages.map((page: { id: string; hasChildren: boolean }) => [
        page.id,
        page.hasChildren,
      ]),
    ).toEqual([
      [root, true],
      [second, false],
    ])
    await purgeSpaces(context, ['PGC'])
  })

  it("l'arbre renvoie au plus 2000 pages avec l'indication de troncature, d'une seule requête", async () => {
    const space = await freshSpace('PGC')
    let rank: string | null = null
    const data = []
    for (let index = 0; index < 2003; index += 1) {
      rank = rankBetween(rank, null)
      data.push({
        spaceId: space,
        rank,
        title: `Page ${index}`,
        contentJson: emptyDocument() as never,
      })
    }
    await context.prisma.page.createMany({ data })

    const response = await send(context, owner, 'get', `/api/spaces/${space}/pages`)
    const counted = countingClient(context)
    const tree = await new PageReadRepo(counted.client).tree(space, owner.id)

    expect(response.status).toBe(200)
    expect(response.body.pages).toHaveLength(2000)
    expect(response.body.truncated).toBe(true)
    expect(response.body.pages[0].title).toBe('Page 0')
    expect(tree.pages).toHaveLength(2000)
    expect(counted.count()).toBe(1)
    await purgeSpaces(context, ['PGC'])
  })

  describe('déplacement', () => {
    const move = (who: Person, id: string, body: object) =>
      send(context, who, 'post', `/api/pages/${id}/move`, body)

    it('réordonne parmi les sœurs, change de parent, revient à la racine', async () => {
      const space = await freshSpace('PGC')
      await joinSpace(context, member, 'space-member', space)
      const a = (await create(owner, { title: 'A' }, space)).body.id
      const b = (await create(owner, { title: 'B' }, space)).body.id
      const c = (await create(owner, { title: 'C' }, space)).body.id

      expect((await move(member, c, { parentId: null, before: a })).status).toBe(200)
      expect(await rootTitles(space)).toEqual(['C', 'A', 'B'])
      await move(member, c, { parentId: null, at: 'bottom' })
      await move(member, a, { parentId: null, after: b })
      expect(await rootTitles(space)).toEqual(['B', 'A', 'C'])

      const under = await move(member, a, { parentId: b })
      expect(under.body).toMatchObject({ parentId: b, ancestors: [{ id: b, title: 'B' }] })
      expect(await rootTitles(space)).toEqual(['B', 'C'])
      const back = await move(member, a, { parentId: null, at: 'top' })
      expect(back.body.parentId).toBeNull()
      expect(await rootTitles(space)).toEqual(['A', 'B', 'C'])
      await purgeSpaces(context, ['PGC'])
    })

    it('refuse un déplacement sous la page elle-même ou sous un descendant (409), sous un autre espace (400), sans clé (403)', async () => {
      const a = await newPage(context, spaceId, 'A', null, owner)
      const b = await newPage(context, spaceId, 'B', a, owner)
      const c = await newPage(context, spaceId, 'C', b, owner)
      const foreign = await newPage(context, otherSpaceId, 'Etrangere', null, owner)

      const results = [
        await move(owner, a, { parentId: a }),
        await move(owner, a, { parentId: c }),
        await move(owner, a, { parentId: foreign }),
        await move(owner, a, { parentId: null, before: foreign }),
        await move(owner, a, { parentId: null, before: a }),
        await move(viewer, c, { parentId: null }),
        await move(owner, c, {}),
      ]

      expect(results.map((response) => response.status)).toEqual([
        409, 409, 400, 400, 400, 403, 400,
      ])
      expect(results[0]?.body).toMatchObject({ reason: 'page_cycle' })
      expect(
        (await context.prisma.page.findUniqueOrThrow({ where: { id: a } })).parentId,
      ).toBeNull()
    })

    it("ne journalise ni la création, ni le titre, ni le déplacement, ni l'archivage", async () => {
      const before = await context.prisma.auditEvent.count({ where: { targetType: 'page' } })
      const id = (await create(owner, { title: 'Silence' })).body.id
      await send(context, owner, 'patch', `/api/pages/${id}`, { title: 'Silence 2' })
      await move(owner, id, { parentId: null, at: 'top' })
      await send(context, owner, 'post', `/api/pages/${id}/archive`, {})
      await send(context, owner, 'post', `/api/pages/${id}/restore`, {})

      expect(await context.prisma.auditEvent.count({ where: { targetType: 'page' } })).toBe(before)
    })
  })

  describe('archivage, restauration, purge', () => {
    const archive = (who: Person, id: string, body: object = {}) =>
      send(context, who, 'post', `/api/pages/${id}/archive`, body)
    const restore = (who: Person, id: string) =>
      send(context, who, 'post', `/api/pages/${id}/restore`, {})

    it("une page qui a des sous-pages ne s'archive qu'avec elles, et tout le sous-arbre disparaît des listes", async () => {
      const space = await freshSpace('PGC')
      const a = await newPage(context, space, 'A', null, owner)
      const b = await newPage(context, space, 'B', a, owner)
      const c = await newPage(context, space, 'C', b, owner)

      const refused = await archive(owner, a)
      const done = await archive(owner, a, { withChildren: true })

      expect(refused.status).toBe(409)
      expect(refused.body).toMatchObject({ reason: 'page_has_children' })
      expect(done.body).toEqual({ archivedCount: 3 })
      const tree = await send(context, owner, 'get', `/api/spaces/${space}/pages`)
      expect(idsOf(tree)).toEqual([])
      expect((await send(context, owner, 'get', `/api/pages/${c}`)).status).toBe(404)
      expect((await send(context, owner, 'get', `/api/pages/${a}/children`)).status).toBe(404)
      expect((await archive(owner, a)).status).toBe(404)
      const stamps = await context.prisma.page.findMany({
        where: { spaceId: space },
        select: { archivedAt: true },
      })
      expect(new Set(stamps.map((row) => row.archivedAt?.getTime())).size).toBe(1)
      await purgeSpaces(context, ['PGC'])
    })

    it('la liste des archives, réservée à qui peut supprimer, ne montre que la racine de ce qui a été archivé ensemble', async () => {
      const space = await freshSpace('PGC')
      await joinSpace(context, member, 'space-member', space)
      const a = await newPage(context, space, 'A', null, owner)
      await newPage(context, space, 'B', a, owner)
      await archive(owner, a, { withChildren: true })

      const list = await send(context, owner, 'get', `/api/spaces/${space}/pages/archived`)
      const forbidden = await send(context, member, 'get', `/api/spaces/${space}/pages/archived`)

      expect(list.body.pages).toEqual([
        { id: a, title: 'A', parentId: null, archivedAt: expect.any(String) },
      ])
      expect(forbidden.status).toBe(403)
      await purgeSpaces(context, ['PGC'])
    })

    it('la restauration relève le sous-arbre, sauf ce qui était déjà archivé avant, et refuse sous un parent archivé', async () => {
      const space = await freshSpace('PGC')
      await joinSpace(context, member, 'space-member', space)
      const a = await newPage(context, space, 'A', null, owner)
      const b = await newPage(context, space, 'B', a, owner)
      const c = await newPage(context, space, 'C', a, owner)
      await archive(owner, c)
      await new Promise((resolve) => setTimeout(resolve, 5))
      await archive(owner, a, { withChildren: true })

      const orphan = await restore(owner, c)
      const parent = await restore(owner, a)
      const notArchived = await restore(owner, a)
      const forbidden = await restore(member, c)

      expect(orphan.status).toBe(409)
      expect(orphan.body).toMatchObject({ reason: 'page_parent_archived' })
      expect(parent.status).toBe(200)
      expect(parent.body).toMatchObject({ id: a, archivedAt: null })
      expect(notArchived.status).toBe(409)
      expect(notArchived.body).toMatchObject({ reason: 'page_not_archived' })
      expect(forbidden.status).toBe(403)
      const rows = await context.prisma.page.findMany({
        where: { spaceId: space },
        select: { id: true, archivedAt: true },
      })
      expect(
        rows
          .filter((row) => row.archivedAt === null)
          .map((row) => row.id)
          .sort(),
      ).toEqual([a, b].sort())
      await purgeSpaces(context, ['PGC'])
    })

    it('la purge supprime pour de bon ce qui est archivé depuis plus de trente jours, sous-arbre compris', async () => {
      const space = await freshSpace('PGC')
      const old = await newPage(context, space, 'Ancienne', null, owner)
      await newPage(context, space, 'Enfant', old, owner)
      const recent = await newPage(context, space, 'Récente', null, owner)
      const live = await newPage(context, space, 'Vivante', null, owner)
      await archive(owner, old, { withChildren: true })
      await archive(owner, recent)
      const day = 24 * 60 * 60 * 1000
      await context.prisma.page.updateMany({
        where: { spaceId: space, archivedAt: { not: null }, OR: [{ id: old }, { parentId: old }] },
        data: { archivedAt: new Date(Date.now() - 31 * day) },
      })
      await context.prisma.page.update({
        where: { id: recent },
        data: { archivedAt: new Date(Date.now() - 29 * day) },
      })

      const purged = await context.app.get(PageArchiveService).purgeExpired()

      expect(purged).toBe(2)
      const left = await context.prisma.page.findMany({
        where: { spaceId: space },
        select: { id: true },
      })
      expect(left.map((row) => row.id).sort()).toEqual([recent, live].sort())
      await purgeSpaces(context, ['PGC'])
    })
  })
})
