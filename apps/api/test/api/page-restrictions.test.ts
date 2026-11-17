import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { PageRestrictionRepo } from '../../src/pages/page-restriction.repo.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import {
  UNKNOWN,
  joinSpace,
  newPage,
  newSpace,
  purgeSpaces,
  restrict,
  user,
} from '../support/documents.js'
import { person, purgePeople, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { countingClient } from '../support/query-count.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@restrictions.example.test'
const KEY = 'PRS'

describe('restrictions de pages : listes, racines, verrous', () => {
  let context: AccountsContext
  let owner: Person
  let member: Person
  let memberB: Person
  let viewer: Person
  let spaceId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    owner = await person(context, `owner${SUFFIX}`)
    member = await person(context, `member${SUFFIX}`)
    memberB = await person(context, `memberb${SUFFIX}`)
    viewer = await person(context, `viewer${SUFFIX}`)
    spaceId = (await newSpace(context, KEY, owner)).id
    await joinSpace(context, member, 'space-member', spaceId)
    await joinSpace(context, memberB, 'space-member', spaceId)
    await joinSpace(context, viewer, 'space-viewer', spaceId)
  })

  afterAll(async () => {
    await purgeSpaces(context, [KEY])
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  const rowOf = (id: string) => context.prisma.page.findUniqueOrThrow({ where: { id } })

  /** P1 > P1a > P1a1 : trois niveaux. */
  const chain = async (): Promise<[string, string, string]> => {
    const p1 = await newPage(context, spaceId, 'P1', null, owner)
    const p1a = await newPage(context, spaceId, 'P1a', p1, owner)
    const p1a1 = await newPage(context, spaceId, 'P1a1', p1a, owner)

    return [p1, p1a, p1a1]
  }

  const auditOf = (action: string, targetId: string): Promise<number> =>
    context.prisma.auditEvent.count({ where: { action, targetId } })

  it('lit les listes propres et les pages dont on hérite, et pose les racines sur tout le sous-arbre', async () => {
    const [p1, p1a, p1a1] = await chain()
    const set = await restrict(context, owner, p1, 'view', [user(owner), user(member)])
    await restrict(context, owner, p1a, 'view', [user(owner)])
    await restrict(context, owner, p1a1, 'edit', [user(owner)])

    const read = await send(context, owner, 'get', `/api/pages/${p1a1}/restrictions`)

    expect(set.status).toBe(200)
    expect(set.body.view.own.map((row: { name: string }) => row.name)).toEqual(['member', 'owner'])
    expect(read.body).toEqual({
      view: {
        own: null,
        inheritedFrom: [
          { id: p1, title: 'P1' },
          { id: p1a, title: 'P1a' },
        ],
      },
      edit: {
        own: [expect.objectContaining({ id: owner.id, type: 'user', active: true })],
        inheritedFrom: [],
      },
    })
    expect(await rowOf(p1)).toMatchObject({ viewRestrictors: [p1], viewRestrictionRootId: p1 })
    expect(await rowOf(p1a)).toMatchObject({
      viewRestrictors: [p1, p1a],
      viewRestrictionRootId: p1a,
    })
    expect(await rowOf(p1a1)).toMatchObject({
      viewRestrictors: [p1, p1a],
      viewRestrictionRootId: p1a,
      editRestrictors: [p1a1],
      editRestrictionRootId: p1a1,
    })
  })

  it('lever la restriction du milieu recalcule les racines du sous-arbre ; lever la dernière les vide', async () => {
    const [p1, p1a, p1a1] = await chain()
    await restrict(context, owner, p1, 'view', [user(owner)])
    await restrict(context, owner, p1a, 'view', [user(owner)])

    await send(context, owner, 'delete', `/api/pages/${p1a}/restrictions/view`)
    expect(await rowOf(p1a1)).toMatchObject({ viewRestrictors: [p1], viewRestrictionRootId: p1 })

    await send(context, owner, 'delete', `/api/pages/${p1}/restrictions/view`)
    expect(await rowOf(p1a1)).toMatchObject({ viewRestrictors: [], viewRestrictionRootId: null })
    expect(await rowOf(p1)).toMatchObject({ viewRestrictors: [], viewRestrictionRootId: null })
  })

  it('un déplacement recalcule les racines du sous-arbre déplacé', async () => {
    const [p1, p1a, p1a1] = await chain()
    const other = await newPage(context, spaceId, 'Autre', null, owner)
    await restrict(context, owner, other, 'view', [user(owner)])

    await send(context, owner, 'post', `/api/pages/${p1}/move`, { parentId: other })
    expect(await rowOf(p1a1)).toMatchObject({
      viewRestrictors: [other],
      viewRestrictionRootId: other,
    })

    const out = await send(context, owner, 'post', `/api/pages/${p1}/move`, { parentId: null })
    expect(out.status).toBe(409)
    await send(context, owner, 'post', `/api/pages/${p1}/move`, {
      parentId: null,
      releaseInherited: true,
    })
    expect(await rowOf(p1a)).toMatchObject({ viewRestrictors: [], viewRestrictionRootId: null })
  })

  it('le recalcul est une seule requête récursive : le nombre de requêtes ne dépend pas de la taille du sous-arbre', async () => {
    const small = await newPage(context, spaceId, 'Petit', null, owner)
    const big = await newPage(context, spaceId, 'Grand', null, owner)
    let parent = big
    for (let level = 0; level < 25; level += 1) {
      parent = await newPage(context, spaceId, `Niveau ${level}`, parent, owner)
    }
    const measure = async (pageId: string): Promise<number> => {
      const counted = countingClient(context)
      const result = await new PageRestrictionRepo(counted.client).set(
        pageId,
        'view',
        [user(owner)],
        owner.id,
      )
      expect(result.kind).toBe('set')

      return counted.count()
    }

    const smallCount = await measure(small)

    expect(smallCount).toBeGreaterThan(1)
    expect(await measure(big)).toBe(smallCount)
  })

  it('refuse une liste sans compte actif, une liste de lecture sans son auteur, un principal inconnu, un corps invalide', async () => {
    const [p1] = await chain()
    const gone = await person(context, `gone${SUFFIX}`, 'deactivated')
    const emptyGroup = await context.prisma.group.create({
      data: { name: 'suite-restriction-empty' },
    })

    const results = [
      await restrict(context, owner, p1, 'edit', [user(gone)]),
      await restrict(context, owner, p1, 'edit', [{ type: 'group', id: emptyGroup.id }]),
      await restrict(context, owner, p1, 'view', [user(member)]),
      await restrict(context, owner, p1, 'view', [user(owner), { type: 'user', id: UNKNOWN }]),
      await restrict(context, owner, p1, 'view', [user(owner), { type: 'group', id: UNKNOWN }]),
      await send(context, owner, 'put', `/api/pages/${p1}/restrictions/view`, { principals: [] }),
      await send(context, owner, 'put', `/api/pages/${p1}/restrictions/view`, {
        principals: [{ type: 'user', id: 'x' }],
      }),
      await send(context, owner, 'put', `/api/pages/${p1}/restrictions/autre`, {
        principals: [user(owner)],
      }),
      await send(context, owner, 'delete', `/api/pages/${p1}/restrictions/autre`),
    ]

    expect(results.map((response) => response.status)).toEqual([
      409, 409, 409, 400, 400, 400, 400, 404, 404,
    ])
    expect(results[0]?.body).toMatchObject({ reason: 'restriction_empty' })
    expect(results[1]?.body).toMatchObject({ reason: 'restriction_empty' })
    expect(results[2]?.body).toMatchObject({ reason: 'restriction_lockout' })
    expect(await context.prisma.pageRestriction.count({ where: { pageId: p1 } })).toBe(0)
    await context.prisma.group.delete({ where: { id: emptyGroup.id } })
  })

  it("l'auteur d'une restriction de lecture peut figurer sur la liste par un groupe", async () => {
    const [p1] = await chain()
    const group = await context.prisma.group.create({ data: { name: 'suite-restriction-owners' } })
    await context.prisma.groupMember.create({ data: { groupId: group.id, userId: owner.id } })

    const response = await restrict(context, owner, p1, 'view', [{ type: 'group', id: group.id }])

    expect(response.status).toBe(200)
    expect(response.body.view.own).toEqual([
      expect.objectContaining({ type: 'group', name: 'suite-restriction-owners' }),
    ])
    await context.prisma.group.delete({ where: { id: group.id } })
  })

  it("une clé manquante refuse : seul un porteur de page.restrict restreint, et une page archivée n'a plus de restriction à poser", async () => {
    const [p1] = await chain()
    const archived = await newPage(context, spaceId, 'Archivée', null, owner)
    await send(context, owner, 'post', `/api/pages/${archived}/archive`, {})

    const byMember = await restrict(context, member, p1, 'view', [user(member)])
    const byViewer = await send(context, viewer, 'delete', `/api/pages/${p1}/restrictions/view`)
    const onArchived = await restrict(context, owner, archived, 'view', [user(owner)])
    const readArchived = await send(context, owner, 'get', `/api/pages/${archived}/restrictions`)

    expect([byMember.status, byViewer.status, onArchived.status, readArchived.status]).toEqual([
      403, 403, 404, 404,
    ])
  })

  it('journalise la pose et la levée, une fois, et relève la version des droits', async () => {
    const [p1] = await chain()
    const version = async (): Promise<string | null> =>
      context.valkey.client.get('jalon:authz:version')
    const before = await version()

    await restrict(context, owner, p1, 'view', [user(owner)])
    const afterSet = await version()
    await send(context, owner, 'delete', `/api/pages/${p1}/restrictions/view`)
    const afterClear = await version()
    await send(context, owner, 'delete', `/api/pages/${p1}/restrictions/view`)

    expect(await auditOf('page.restrict', p1)).toBe(1)
    expect(await auditOf('page.unrestrict', p1)).toBe(1)
    expect(new Set([before, afterSet, afterClear]).size).toBe(3)
    expect(await version()).toBe(afterClear)
  })

  it("une restriction d'édition ne laisse modifier que la liste, sans toucher à la lecture, et l'édition suppose la lecture", async () => {
    const [p1, p1a] = await chain()
    await restrict(context, owner, p1, 'edit', [user(owner), user(memberB)])

    const read = await send(context, member, 'get', `/api/pages/${p1a}`)
    const rename = await send(context, member, 'patch', `/api/pages/${p1a}`, { title: 'Non' })
    const child = await send(context, member, 'post', `/api/spaces/${spaceId}/pages`, {
      title: 'Non',
      parentId: p1a,
    })
    const archive = await send(context, member, 'post', `/api/pages/${p1a}/archive`, {})
    const editor = await send(context, memberB, 'patch', `/api/pages/${p1a}`, { title: 'Oui' })
    const editorRead = await send(context, memberB, 'get', `/api/pages/${p1a}`)

    expect(read.status).toBe(200)
    expect(read.body.permissions).toEqual(expect.arrayContaining(['page.read', 'page.comment']))
    expect(read.body.permissions).not.toContain('page.edit')
    expect(read.body.editRestricted).toBe(true)
    expect([rename.status, child.status, archive.status]).toEqual([403, 403, 403])
    expect(editor.status).toBe(200)
    expect(editorRead.body.permissions).toContain('page.edit')

    // Un compte sur la liste d'édition mais pas sur celle de lecture ne voit pas la page.
    await restrict(context, owner, p1a, 'view', [user(owner), user(member)])
    const unseen = await send(context, memberB, 'patch', `/api/pages/${p1a}`, { title: 'Non' })
    expect(unseen.status).toBe(404)
  })
})
