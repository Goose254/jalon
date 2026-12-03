import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { PageWriteRepo } from '../../src/pages/page-write.repo.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { joinSpace, newPage, newSpace, purgeSpaces, restrict, user } from '../support/documents.js'
import { testOutbox } from '../support/outbox.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { countingClient } from '../support/query-count.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@page-archive-protected.example.test'
const KEY = 'PAP'
const PROTECTED = { statusCode: 409, reason: 'page_subtree_protected' }

describe("archivage d'un sous-arbre qui garde des pages protégées", () => {
  let context: AccountsContext
  let owner: Person
  let member: Person
  let admin: Person
  let spaceId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    owner = await person(context, `owner${SUFFIX}`)
    member = await person(context, `member${SUFFIX}`)
    admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
    await purgeSpaces(context, [KEY])
    spaceId = (await newSpace(context, KEY, owner)).id
    await joinSpace(context, member, 'space-admin', spaceId)
    await joinSpace(context, admin, 'space-admin', spaceId)
  })

  afterAll(async () => {
    await purgeSpaces(context, [KEY])
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  const archive = (who: Person, id: string, body: object = { withChildren: true }) =>
    send(context, who, 'post', `/api/pages/${id}/archive`, body)
  const page = (title: string, parentId: string | null = null) =>
    newPage(context, spaceId, title, parentId, owner)
  const aliveCount = (): Promise<number> =>
    context.prisma.page.count({ where: { spaceId, archivedAt: null } })
  const clear = async (): Promise<void> => {
    await context.prisma.page.deleteMany({ where: { spaceId } })
  }

  /** Reserve une page à `owner` et aux personnes données, en lecture ou en écriture. */
  const restrictTo = async (
    id: string,
    kind: 'view' | 'edit',
    others: readonly Person[] = [],
  ): Promise<void> => {
    const response = await restrict(context, owner, id, kind, [owner, ...others].map(user))
    expect(response.status).toBeLessThan(300)
  }

  it("refuse l'archivage avec ou sans les sous-pages quand un enfant est caché, sans rien archiver", async () => {
    await clear()
    const parent = await page('Parent')
    const hidden = await page('Caché', parent)
    await restrictTo(hidden, 'view')

    const without = await archive(member, parent, {})
    const withAll = await archive(member, parent)

    expect(without.status).toBe(409)
    expect(without.body).toMatchObject(PROTECTED)
    expect(withAll.status).toBe(409)
    expect(withAll.body).toEqual(without.body)
    expect(await aliveCount()).toBe(2)
  })

  it("répond pareil, sans compte ni identifiant, qu'il y ait une ou cinq pages protégées", async () => {
    await clear()
    const one = await page('Un')
    const first = await page('Caché 1', one)
    await restrictTo(first, 'view')
    const five = await page('Cinq')
    for (let i = 0; i < 5; i += 1) {
      await restrictTo(await page(`Caché ${i}`, five), 'view')
    }

    const small = await archive(member, one)
    const large = await archive(member, five)

    expect(large.status).toBe(409)
    expect(large.body).toEqual(small.body)
    expect(Object.keys(large.body).sort()).toEqual(['message', 'reason', 'statusCode'])
  })

  it("refuse quand un enfant visible est sous une restriction d'édition qui exclut l'appelant", async () => {
    await clear()
    const parent = await page('Parent')
    const child = await page('Verrouillé', parent)
    await restrictTo(child, 'edit')

    const refused = await archive(member, parent)

    expect(refused.status).toBe(409)
    expect(refused.body).toMatchObject(PROTECTED)
    expect(await aliveCount()).toBe(2)
  })

  it('laisse la personne listée archiver le même sous-arbre, la liste directe comme par un groupe', async () => {
    await clear()
    const parent = await page('Parent')
    const hidden = await page('Caché', parent)
    const locked = await page('Verrouillé', parent)
    await restrictTo(hidden, 'view', [member])
    await restrictTo(locked, 'edit', [member])

    const done = await archive(member, parent)

    expect(done.status).toBe(200)
    expect(done.body).toEqual({ archivedCount: 3 })

    await clear()
    const group = await context.prisma.group.create({ data: { name: 'suite-archive-protected' } })
    await context.prisma.groupMember.create({ data: { groupId: group.id, userId: member.id } })
    const root = await page('Racine')
    const viaGroup = await page('Par groupe', root)
    const refused = await restrict(context, owner, viaGroup, 'view', [
      user(owner),
      { type: 'group', id: group.id },
    ])
    expect(refused.status).toBeLessThan(300)

    const grouped = await archive(member, root)

    expect(grouped.body).toEqual({ archivedCount: 2 })
    await context.prisma.groupMember.deleteMany({ where: { groupId: group.id } })
    await context.prisma.group.delete({ where: { id: group.id } })
  })

  it("n'accorde aucune exception à l'administrateur de l'instance hors liste", async () => {
    await clear()
    const parent = await page('Parent')
    const hidden = await page('Caché', parent)
    const locked = await page('Verrouillé', parent)
    await restrictTo(hidden, 'view', [member])
    await restrictTo(locked, 'edit', [member])

    const refused = await archive(admin, parent)

    expect(refused.status).toBe(409)
    expect(refused.body).toMatchObject(PROTECTED)
    expect(await aliveCount()).toBe(3)
  })

  it('voit une page protégée tout en bas de trois niveaux, dossier compris', async () => {
    await clear()
    const top = await page('Haut')
    const middle = await page('Milieu', top)
    const folder = await send(context, owner, 'post', `/api/spaces/${spaceId}/pages`, {
      title: 'Dossier',
      kind: 'folder',
      parentId: middle,
    })
    await restrictTo(folder.body.id, 'view')
    const sibling = await page('Voisin', top)
    const deep = await page('Fond', sibling)
    await restrictTo(deep, 'edit')

    const viaFolder = await archive(member, top)
    await context.prisma.page.update({
      where: { id: folder.body.id },
      data: { archivedAt: new Date() },
    })
    const viaDeep = await archive(member, top)

    expect(viaFolder.body).toMatchObject(PROTECTED)
    expect(viaDeep.body).toMatchObject(PROTECTED)
    expect(await aliveCount()).toBe(4)
  })

  it("répond page_has_children pour des enfants visibles et ne compte que ce qu'il archive", async () => {
    await clear()
    const parent = await page('Parent')
    const child = await page('Enfant', parent)
    await page('Petit-enfant', child)

    const refused = await archive(member, parent, {})
    const done = await archive(member, parent)

    expect(refused.body).toMatchObject({ statusCode: 409, reason: 'page_has_children' })
    expect(done.body).toEqual({ archivedCount: 3 })
  })

  it('décide avec le même nombre de requêtes pour un sous-arbre de 1 ou de 26 pages', async () => {
    await clear()
    const small = await page('Petit')
    await restrictTo(await page('Caché', small), 'view')
    const large = await page('Grand')
    await restrictTo(await page('Caché', large), 'view')
    for (let i = 0; i < 24; i += 1) {
      await page(`Visible ${i}`, large)
    }
    const { client, count } = countingClient(context)
    const writes = new PageWriteRepo(client, testOutbox(client))

    expect(await writes.archive(small, true, member.id)).toEqual({ kind: 'protected' })
    const one = count()
    expect(await writes.archive(large, true, member.id)).toEqual({ kind: 'protected' })

    expect(count() - one).toBe(one)
  })
})
