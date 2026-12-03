import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { seedWorld } from './world.js'
import type { World } from './world.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call } from '../support/admin.js'
import { grantSpaceRole } from '../support/authz.js'
import {
  FORBIDDEN,
  NOT_FOUND,
  UNKNOWN,
  idsOf,
  joinSpace,
  newPage,
  newSpace,
  purgeSpaces,
  restrict,
  user,
} from '../support/documents.js'
import { person, purgePeople, roleIdOf, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@hiddenpages.example.test'
const KEY = 'HPG'

describe('évaluation des droits : espaces et pages cachés', () => {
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
    await joinSpace(context, viewer, 'space-viewer', spaceId)
    await joinSpace(context, member, 'space-member', spaceId)
    await joinSpace(context, memberB, 'space-member', spaceId)
    const group = await context.prisma.group.create({ data: { name: 'suite-docs-readers' } })
    await context.prisma.groupMember.create({ data: { groupId: group.id, userId: grouped.id } })
    await grantSpaceRole(context.prisma, { type: 'group', id: group.id }, 'space-member', spaceId)
  })

  afterAll(async () => {
    await purgeSpaces(context, [KEY])
    await purgePeople(context, SUFFIX)
    await world.cleanup()
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  const groupId = async (): Promise<string> =>
    (await context.prisma.group.findFirstOrThrow({ where: { name: 'suite-docs-readers' } })).id

  /** Un petit arbre neuf : P1 > P1a > P1a1, et P2 à côté, sans restriction. */
  const tree = async (): Promise<{ p1: string; p1a: string; p1a1: string; p2: string }> => {
    const p1 = await newPage(context, spaceId, 'P1', null, owner)
    const p1a = await newPage(context, spaceId, 'P1a', p1, owner)
    const p1a1 = await newPage(context, spaceId, 'P1a1', p1a, owner)
    const p2 = await newPage(context, spaceId, 'P2', null, owner)

    return { p1, p1a, p1a1, p2 }
  }

  const get = (who: Person, path: string) => send(context, who, 'get', path)

  /** Toutes les routes qui visent une page ; chacune répond 404 à qui ne la voit pas. */
  const pageRoutes = (pageId: string) =>
    [
      ['get', `/api/pages/${pageId}`],
      ['get', `/api/pages/${pageId}/children`],
      ['patch', `/api/pages/${pageId}`, { title: 'Autre' }],
      ['put', `/api/pages/${pageId}/content`, { content: { type: 'doc', content: [] } }],
      ['post', `/api/pages/${pageId}/collab-ticket`, {}],
      ['post', `/api/pages/${pageId}/move`, { parentId: null }],
      ['post', `/api/pages/${pageId}/duplicate`, {}],
      ['get', `/api/pages/${pageId}/listing?sort=title&order=desc`],
      ['post', `/api/pages/${pageId}/archive`, {}],
      ['post', `/api/pages/${pageId}/restore`, {}],
      ['get', `/api/pages/${pageId}/restrictions`],
      ['put', `/api/pages/${pageId}/restrictions/view`, { principals: [user(owner)] }],
      ['put', `/api/pages/${pageId}/restrictions/edit`, { principals: [user(owner)] }],
      ['delete', `/api/pages/${pageId}/restrictions/view`],
      ['delete', `/api/pages/${pageId}/restrictions/edit`],
      ['get', `/api/pages/${pageId}/versions`],
      ['get', `/api/pages/${pageId}/versions/${UNKNOWN}`],
      ['post', `/api/pages/${pageId}/versions`, {}],
      ['patch', `/api/pages/${pageId}/versions/${UNKNOWN}`, { label: 'x' }],
      ['post', `/api/pages/${pageId}/versions/${UNKNOWN}/restore`, {}],
      ['get', `/api/pages/${pageId}/comments`],
      ['post', `/api/pages/${pageId}/comments`, { body: { type: 'doc', content: [] } }],
      ['patch', `/api/pages/${pageId}/comments/${UNKNOWN}`, { body: { type: 'doc', content: [] } }],
      ['delete', `/api/pages/${pageId}/comments/${UNKNOWN}`],
      ['post', `/api/pages/${pageId}/comments/${UNKNOWN}/resolve`, {}],
      ['post', `/api/pages/${pageId}/comments/${UNKNOWN}/reopen`, {}],
      ['get', `/api/pages/${pageId}/attachments`],
      ['post', `/api/pages/${pageId}/attachments`, {}],
      ['get', `/api/pages/${pageId}/attachments/${UNKNOWN}/content`],
      ['get', `/api/pages/${pageId}/attachments/${UNKNOWN}/image`],
      ['delete', `/api/pages/${pageId}/attachments/${UNKNOWN}`],
      ['get', `/api/pages/${pageId}/references`],
      ['get', `/api/pages/${pageId}/mentioned-in`],
      ['get', `/api/pages/${pageId}/export.md`],
      ['get', `/api/pages/${pageId}/listing`],
      ['get', `/api/pages/${pageId}/relations`],
      ['post', `/api/pages/${pageId}/relations`, { target: { kind: 'page', id: UNKNOWN } }],
      ['delete', `/api/pages/${pageId}/relations/${UNKNOWN}`],
      ['put', `/api/pages/${pageId}/favourite`],
      ['delete', `/api/pages/${pageId}/favourite`],
    ] as const

  const expectHidden = async (who: Person, pageId: string, label: string): Promise<void> => {
    for (const [method, path, body] of pageRoutes(pageId)) {
      const response = await send(context, who, method, path, body)
      expect(response.status, `${label} ${method} ${path}`).toBe(404)
      expect(response.body, `${label} ${method} ${path}`).toEqual(NOT_FOUND)
    }
  }

  describe("l'existence d'un espace autonome reste cachée", () => {
    it('un espace illisible, inconnu ou mal formé répond le même 404, pour toute route', async () => {
      const targets = [spaceId, UNKNOWN, 'pas-un-identifiant', spaceId.toUpperCase()]
      const routes = [
        ['get', ''],
        ['patch', ''],
        ['post', '/archive'],
        ['post', '/restore'],
        ['get', '/members'],
        ['post', '/members'],
        ['patch', `/members/${UNKNOWN}`],
        ['delete', `/members/${UNKNOWN}`],
        ['get', '/roles'],
        ['get', '/pages'],
        ['get', '/root-pages'],
        ['get', '/pages/archived'],
        ['get', '/listing'],
        ['post', '/pages'],
      ] as const
      for (const who of [outsider, instanceAdmin]) {
        for (const target of targets) {
          for (const [method, suffix] of routes) {
            const response = await send(context, who, method, `/api/spaces/${target}${suffix}`)
            expect(response.status, `${method} ${target}${suffix}`).toBe(404)
            expect(response.body).toEqual(NOT_FOUND)
          }
        }
      }
    })

    it("une page inconnue, mal formée ou d'un espace illisible répond le même 404, pour toute route", async () => {
      const { p1 } = await tree()
      for (const who of [outsider, instanceAdmin]) {
        for (const target of [p1, UNKNOWN, 'pas-un-identifiant']) {
          await expectHidden(who, target, `${who.email} ${target}`)
        }
      }
    })

    it('la liste des espaces ne contient que les espaces lisibles', async () => {
      const keys = async (who: Person): Promise<string[]> =>
        (await get(who, '/api/spaces')).body.spaces.map((row: { key: string }) => row.key)

      expect(await keys(outsider)).toEqual([])
      expect(await keys(instanceAdmin)).toEqual([])
      expect(await keys(viewer)).toEqual([KEY])
      expect(await keys(grouped)).toEqual([KEY])
    })

    it("l'espace d'un administrateur d'instance qui s'est accordé un rôle devient lisible, et l'accord est journalisé", async () => {
      const keyOf = 'HPS'
      const second = await newSpace(context, keyOf, owner)
      try {
        expect((await get(instanceAdmin, `/api/spaces/${second.id}`)).status).toBe(404)
        const granted = await send(
          context,
          instanceAdmin,
          'post',
          `/api/admin/spaces/${second.id}/self-grant`,
          { role: 'space-viewer' },
        )

        expect(granted.status).toBe(201)
        expect(granted.body.selfGranted).toBe(true)
        expect((await get(instanceAdmin, `/api/spaces/${second.id}`)).status).toBe(200)
        expect(
          await context.prisma.auditEvent.count({
            where: { action: 'space.self_grant', targetId: second.id },
          }),
        ).toBe(1)
      } finally {
        await purgeSpaces(context, [keyOf])
      }
    })
  })

  describe("la base de connaissances d'un projet suit le projet", () => {
    const kbOf = async (): Promise<string> =>
      (await context.prisma.space.findUniqueOrThrow({ where: { projectId: world.projectA.id } })).id

    it('un lecteur du projet lit sa base de connaissances, les autres reçoivent le même 404 que pour un espace inconnu', async () => {
      const kb = await kbOf()
      const own = await call(context, 'get', `/api/spaces/${kb}`, await world.cookieOf('viewerA'))
      expect(own.status).toBe(200)
      expect(own.body).toMatchObject({ key: 'MXA', projectId: world.projectA.id })

      for (const persona of ['noGrant', 'adminB', 'instanceAdmin', 'customAuditor'] as const) {
        const cookie = await world.cookieOf(persona)
        for (const path of [
          `/api/spaces/${kb}`,
          `/api/spaces/${kb}/pages`,
          `/api/spaces/${kb}/members`,
        ]) {
          const response = await call(context, 'get', path, cookie)
          expect(response.status, `${persona} ${path}`).toBe(404)
          expect(response.body).toEqual(NOT_FOUND)
        }
      }
    })

    it('la liste des espaces suit les projets lisibles', async () => {
      const keys = async (persona: 'adminB' | 'groupMemberA' | 'noGrant'): Promise<string[]> =>
        (await call(context, 'get', '/api/spaces', await world.cookieOf(persona))).body.spaces.map(
          (row: { key: string }) => row.key,
        )

      expect(await keys('adminB')).toEqual(['MXB'])
      expect(await keys('groupMemberA')).toEqual(['MXA'])
      expect(await keys('noGrant')).toEqual([])
    })

    it("les réglages et les membres d'une base de connaissances se gèrent par le projet : 403 pour un administrateur du projet", async () => {
      const kb = await kbOf()
      const cookie = await world.cookieOf('adminA')

      for (const [method, path] of [
        ['patch', `/api/spaces/${kb}`],
        ['post', `/api/spaces/${kb}/archive`],
        ['post', `/api/spaces/${kb}/members`],
      ] as const) {
        const response = await call(context, method, path, cookie)
        expect(response.status, `${method} ${path}`).toBe(403)
        expect(response.body).toEqual(FORBIDDEN)
      }
    })

    it('une page de la base de connaissances se lit avec le projet, et son rôle de projet porte les clés de page', async () => {
      const kb = await kbOf()
      const author = await person(context, `kbauthor${SUFFIX}`)
      const page = await newPage(context, kb, 'Page du projet', null, author)

      const reader = await call(
        context,
        'get',
        `/api/pages/${page}`,
        await world.cookieOf('viewerA'),
      )
      const writer = await call(
        context,
        'patch',
        `/api/pages/${page}`,
        await world.cookieOf('viewerA'),
      )
      const member = await call(
        context,
        'get',
        `/api/pages/${page}`,
        await world.cookieOf('memberA'),
      )
      const outside = await call(
        context,
        'get',
        `/api/pages/${page}`,
        await world.cookieOf('adminB'),
      )

      expect([reader.status, writer.status, member.status, outside.status]).toEqual([
        200, 403, 200, 404,
      ])
      expect(reader.body.permissions).toEqual(['page.read', 'project.read'])
      expect(member.body.permissions).toEqual(expect.arrayContaining(['page.create', 'page.edit']))
      expect(outside.body).toEqual(NOT_FOUND)
    })
  })

  describe('une restriction de lecture cache la page et son sous-arbre, partout', () => {
    it("un lecteur hors de la liste, un inconnu et un administrateur de l'instance reçoivent le même 404 sur toute route", async () => {
      const { p1, p1a, p1a1 } = await tree()
      expect((await restrict(context, owner, p1, 'view', [user(owner), user(member)])).status).toBe(
        200,
      )
      // L'administrateur de l'instance entre dans l'espace par un accord audité : la restriction le cache encore.
      await grantSpaceRole(
        context.prisma,
        { type: 'user', id: instanceAdmin.id },
        'space-admin',
        spaceId,
      )
      await context.valkey.client.incr('jalon:authz:version')

      for (const [who, label] of [
        [viewer, 'lecteur'],
        [memberB, 'membre hors liste'],
        [outsider, 'inconnu'],
        [instanceAdmin, 'administrateur'],
      ] as const) {
        for (const page of [p1, p1a, p1a1]) {
          await expectHidden(who, page, label)
        }
      }
      // Créer sous une page cachée répond comme sous une page inconnue, pour qui peut créer dans l'espace.
      for (const who of [memberB, instanceAdmin]) {
        const under = (parentId: string) =>
          send(context, who, 'post', `/api/spaces/${spaceId}/pages`, { title: 'Enfant', parentId })
        const hidden = await under(p1a)
        const unknown = await under(UNKNOWN)
        expect([hidden.status, unknown.status]).toEqual([404, 404])
        expect(hidden.body).toEqual(unknown.body)
      }
    })

    it("un membre de la liste, directement ou par un groupe, lit l'historique, les commentaires, les pièces jointes, les références et l'export", async () => {
      const { p1, p1a1 } = await tree()
      await restrict(context, owner, p1, 'view', [
        user(owner),
        user(member),
        { type: 'group', id: await groupId() },
      ])

      for (const who of [member, grouped]) {
        for (const suffix of [
          'versions',
          'comments',
          'attachments',
          'references',
          'mentioned-in',
          'export.md',
        ]) {
          const response = await get(who, `/api/pages/${p1a1}/${suffix}`)
          expect(response.status, `${who.email} ${suffix}`).toBe(200)
        }
      }
    })

    it("la page cachée et ses descendants sont absents de l'arbre, des enfants, des racines et des archives", async () => {
      const { p1, p1a, p1a1, p2 } = await tree()
      await restrict(context, owner, p1, 'view', [user(owner), user(member)])
      await send(context, owner, 'post', `/api/pages/${p1}/archive`, { withChildren: true })
      await send(context, owner, 'post', `/api/pages/${p1}/restore`, {})

      for (const who of [viewer, memberB]) {
        const treeOf = await get(who, `/api/spaces/${spaceId}/pages`)
        expect(idsOf(treeOf)).toContain(p2)
        for (const hidden of [p1, p1a, p1a1]) {
          expect(idsOf(treeOf)).not.toContain(hidden)
        }
        expect(idsOf(await get(who, `/api/spaces/${spaceId}/root-pages`))).not.toContain(p1)
      }
      expect(idsOf(await get(member, `/api/spaces/${spaceId}/pages`))).toEqual(
        expect.arrayContaining([p1, p1a, p1a1, p2]),
      )
      // Une page archivée et cachée n'apparaît pas non plus dans la liste des archives du lecteur autorisé à la voir.
      await send(context, owner, 'post', `/api/pages/${p1a}/archive`, { withChildren: true })
      const archived = await get(owner, `/api/spaces/${spaceId}/pages/archived`)
      expect(idsOf(archived)).toContain(p1a)
      const asViewerAdmin = await get(instanceAdmin, `/api/spaces/${spaceId}/pages/archived`)
      expect(idsOf(asViewerAdmin)).not.toContain(p1a)
    })

    it("un membre de la liste lit la page, directement ou par un groupe, et un enfant sans restriction propre l'hérite", async () => {
      const { p1, p1a, p1a1 } = await tree()
      const group = await groupId()
      await restrict(context, owner, p1, 'view', [user(owner), { type: 'group', id: group }])

      expect((await get(grouped, `/api/pages/${p1a1}`)).status).toBe(200)
      expect((await get(owner, `/api/pages/${p1a}`)).status).toBe(200)
      expect((await get(member, `/api/pages/${p1}`)).status).toBe(404)

      const direct = await restrict(context, owner, p1, 'view', [user(owner), user(member)])
      expect(direct.status).toBe(200)
      expect((await get(member, `/api/pages/${p1a1}`)).status).toBe(200)
      expect((await get(grouped, `/api/pages/${p1a1}`)).status).toBe(404)
    })

    it("la page cachée n'apparaît ni dans l'accueil (modifiées, favoris, consultations) ni dans la palette, et ne se note pas comme consultée", async () => {
      const { p1, p1a1 } = await tree()
      await context.prisma.page.update({ where: { id: p1a1 }, data: { lastEditorId: memberB.id } })
      await send(context, memberB, 'put', `/api/pages/${p1a1}/favourite`)
      for (const who of [memberB, member, instanceAdmin]) {
        await context.prisma.recentView.upsert({
          where: { userId_kind_targetId: { userId: who.id, kind: 'page', targetId: p1a1 } },
          create: { userId: who.id, kind: 'page', targetId: p1a1 },
          update: {},
        })
      }
      if (
        (await context.prisma.roleBinding.count({
          where: { principalId: instanceAdmin.id, scopeId: spaceId },
        })) === 0
      ) {
        await grantSpaceRole(
          context.prisma,
          { type: 'user', id: instanceAdmin.id },
          'space-admin',
          spaceId,
        )
      }
      await context.valkey.client.incr('jalon:authz:version')
      const visibleBefore = await get(memberB, '/api/home')

      await restrict(context, owner, p1, 'view', [user(owner), user(member)])
      const homes = await Promise.all(
        [memberB, instanceAdmin, member].map((who) => get(who, '/api/home')),
      )
      const palette = await get(memberB, '/api/recents')
      const record = await send(context, memberB, 'post', '/api/recents', {
        kind: 'page',
        id: p1a1,
      })
      const unknown = await send(context, memberB, 'post', '/api/recents', {
        kind: 'page',
        id: UNKNOWN,
      })

      expect(visibleBefore.body.pages.edited.map((page: { id: string }) => page.id)).toEqual([p1a1])
      expect(visibleBefore.body.pages.starred.map((page: { id: string }) => page.id)).toEqual([
        p1a1,
      ])
      expect(visibleBefore.body.recents.map((entry: { id: string }) => entry.id)).toEqual([p1a1])
      for (const [index, label] of ['membre hors liste', 'administrateur'].entries()) {
        const body = homes[index]?.body
        expect(body.pages, label).toEqual({ edited: [], starred: [] })
        expect(body.recents, label).toEqual([])
        expect(JSON.stringify(body), label).not.toContain('P1a1')
      }
      expect(palette.body).toEqual({ items: [] })
      expect([record.status, record.body]).toEqual([unknown.status, unknown.body])
      // Un membre de la liste voit toujours ce qu'il a consulté.
      expect(homes[2]?.body.recents.map((entry: { id: string }) => entry.id)).toEqual([p1a1])
    })

    it('la page redevient visible partout quand la restriction est levée', async () => {
      const { p1, p1a1 } = await tree()
      await restrict(context, owner, p1, 'view', [user(owner)])
      expect((await get(viewer, `/api/pages/${p1a1}`)).status).toBe(404)

      const lifted = await send(context, owner, 'delete', `/api/pages/${p1}/restrictions/view`)

      expect(lifted.status).toBe(204)
      expect((await get(viewer, `/api/pages/${p1a1}`)).status).toBe(200)
      expect(idsOf(await get(viewer, `/api/spaces/${spaceId}/pages`))).toContain(p1a1)
    })

    it("déplacer sous un ancêtre restreint cache la page ; en sortir ne se fait qu'avec l'accord de lever les restrictions héritées", async () => {
      const { p1, p1a, p2 } = await tree()
      await restrict(context, owner, p1, 'view', [user(owner), user(member)])

      const into = await send(context, owner, 'post', `/api/pages/${p2}/move`, { parentId: p1 })
      expect(into.status).toBe(200)
      expect((await get(viewer, `/api/pages/${p2}`)).status).toBe(404)
      expect((await get(member, `/api/pages/${p2}`)).status).toBe(200)

      const refused = await send(context, owner, 'post', `/api/pages/${p1a}/move`, {
        parentId: null,
      })
      expect(refused.status).toBe(409)
      expect(refused.body).toMatchObject({ reason: 'page_restriction_lost', kinds: ['view'] })
      expect((await get(viewer, `/api/pages/${p1a}`)).status).toBe(404)

      const released = await send(context, owner, 'post', `/api/pages/${p1a}/move`, {
        parentId: null,
        releaseInherited: true,
      })
      expect(released.status).toBe(200)
      expect((await get(viewer, `/api/pages/${p1a}`)).status).toBe(200)
      expect(
        await context.prisma.auditEvent.count({
          where: { action: 'page.unrestrict', targetId: p1a },
        }),
      ).toBe(1)
    })

    it('déplacer sous une page cachée répond comme pour une page inconnue, et une restriction propre suit la page déplacée', async () => {
      const { p1, p1a, p2 } = await tree()
      await restrict(context, owner, p1, 'view', [user(owner)])
      await restrict(context, owner, p2, 'view', [user(owner), user(viewer)])

      const p3 = await newPage(context, spaceId, 'P3', null, owner)
      const hidden = await send(context, memberB, 'post', `/api/pages/${p3}/move`, { parentId: p1 })
      const unknown = await send(context, memberB, 'post', `/api/pages/${p3}/move`, {
        parentId: UNKNOWN,
      })
      expect([hidden.status, unknown.status]).toEqual([404, 404])
      expect(hidden.body).toEqual(unknown.body)

      // P2 porte sa propre restriction : elle reste en place quand la page sort de l'arbre restreint.
      await send(context, owner, 'post', `/api/pages/${p1a}/move`, {
        parentId: null,
        releaseInherited: true,
      })
      const moved = await send(context, owner, 'post', `/api/pages/${p2}/move`, { parentId: p1a })
      expect(moved.status).toBe(200)
      expect((await get(viewer, `/api/pages/${p2}`)).status).toBe(200)
      const out = await send(context, owner, 'post', `/api/pages/${p2}/move`, { parentId: null })
      expect(out.status).toBe(200)
      expect((await get(viewer, `/api/pages/${p2}`)).status).toBe(200)
      expect((await get(memberB, `/api/pages/${p2}`)).status).toBe(404)
    })
  })

  describe('un déplacement vers un autre espace ne révèle rien', () => {
    it('un espace de destination caché et une page cachée répondent le même 404 que des identifiants inconnus', async () => {
      const { p1 } = await tree()
      await restrict(context, owner, p1, 'view', [user(owner)])
      const p3 = await newPage(context, spaceId, 'P3 de passage', null, owner)

      const toHiddenSpace = await send(context, memberB, 'post', `/api/pages/${p3}/move`, {
        parentId: null,
        spaceId: UNKNOWN,
      })
      const hiddenPage = await send(context, memberB, 'post', `/api/pages/${p1}/move`, {
        parentId: null,
        spaceId: UNKNOWN,
      })
      const unknownPage = await send(context, memberB, 'post', `/api/pages/${UNKNOWN}/move`, {
        parentId: null,
        spaceId: UNKNOWN,
      })

      expect([toHiddenSpace.status, hiddenPage.status, unknownPage.status]).toEqual([404, 404, 404])
      expect(hiddenPage.body).toEqual(unknownPage.body)
    })
  })

  describe('restrictions imbriquées : toutes les listes de la chaîne comptent', () => {
    it('à trois niveaux, il faut figurer sur chaque liste ; la plus proche seule ne suffit pas', async () => {
      const { p1, p1a, p1a1 } = await tree()
      await restrict(context, owner, p1, 'view', [user(owner), user(member), user(memberB)])
      await restrict(context, owner, p1a, 'view', [user(owner), user(memberB), user(grouped)])
      await restrict(context, owner, p1a1, 'view', [user(owner), user(member), user(memberB)])

      const status = async (who: Person, page: string): Promise<number> =>
        (await get(who, `/api/pages/${page}`)).status

      // member : P1 oui, P1a non (hors liste), donc P1a1 non malgré sa place sur la liste de P1a1.
      expect([
        await status(member, p1),
        await status(member, p1a),
        await status(member, p1a1),
      ]).toEqual([200, 404, 404])
      // grouped : hors de P1, donc rien, malgré la liste de P1a.
      expect([
        await status(grouped, p1),
        await status(grouped, p1a),
        await status(grouped, p1a1),
      ]).toEqual([404, 404, 404])
      expect([
        await status(memberB, p1),
        await status(memberB, p1a),
        await status(memberB, p1a1),
      ]).toEqual([200, 200, 200])
      expect([
        await status(owner, p1),
        await status(owner, p1a),
        await status(owner, p1a1),
      ]).toEqual([200, 200, 200])

      const ids = async (who: Person): Promise<string[]> =>
        idsOf(await get(who, `/api/spaces/${spaceId}/pages`))
      expect(await ids(member)).toEqual(expect.arrayContaining([p1]))
      expect(await ids(member)).not.toContain(p1a)
      expect(await ids(member)).not.toContain(p1a1)
      expect(await ids(grouped)).not.toContain(p1)
      expect(await ids(memberB)).toEqual(expect.arrayContaining([p1, p1a, p1a1]))
    })

    it('lever la restriction du milieu rouvre la chaîne à ceux qui figurent sur les autres listes', async () => {
      const { p1, p1a, p1a1 } = await tree()
      await restrict(context, owner, p1, 'view', [user(owner), user(member)])
      await restrict(context, owner, p1a, 'view', [user(owner)])
      expect((await get(member, `/api/pages/${p1a1}`)).status).toBe(404)

      await send(context, owner, 'delete', `/api/pages/${p1a}/restrictions/view`)

      expect((await get(member, `/api/pages/${p1a1}`)).status).toBe(200)
      expect((await get(memberB, `/api/pages/${p1a1}`)).status).toBe(404)
    })
  })

  it("le rôle d'un lecteur d'espace n'ouvre rien : une clé qui manque répond 403, une page hors liste 404", async () => {
    const { p2 } = await tree()
    const edit = await send(context, viewer, 'patch', `/api/pages/${p2}`, { title: 'Nouveau' })
    const restricted = await send(context, owner, 'put', `/api/pages/${p2}/restrictions/view`, {
      principals: [user(owner)],
    })

    expect(edit.status).toBe(403)
    expect(edit.body).toEqual(FORBIDDEN)
    expect(restricted.status).toBe(200)
    expect(
      (await send(context, viewer, 'patch', `/api/pages/${p2}`, { title: 'Nouveau' })).status,
    ).toBe(404)
  })

  it('un compte désactivé ne voit rien, et son rôle reste en place', async () => {
    const { p2 } = await tree()
    const gone = await person(context, `gone${SUFFIX}`, 'deactivated')
    await joinSpace(context, gone, 'space-admin', spaceId)

    expect((await get(gone, `/api/pages/${p2}`)).status).toBe(401)
    expect(await roleIdOf(context, 'space-admin')).toBeTruthy()
  })
})
