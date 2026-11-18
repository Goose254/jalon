import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { newPage, newSpace, purgeSpaces, restrict, user } from '../support/documents.js'
import { purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
  v1,
} from '../support/service-accounts.js'
import { createIssue, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@v1hidden.example.test'
const WORD = 'Zébrure'
const UNKNOWN = '00000000-0000-7000-8000-000000000009'

type Item = { key?: string; id?: string; title: string }

describe("l'API publique ne montre rien que le jeton ne lit pas", () => {
  let context: AccountsContext
  let world: TicketWorld
  let admin: Person
  let token: string
  let narrowedToken: string
  let hiddenProject: { id: string; key: string }
  let hiddenTicketKey: string
  let openSpace: { id: string; key: string }
  let hiddenSpace: { id: string; key: string }
  let openPage: string
  let restrictedPage: string
  let restrictedChild: string
  let hiddenSpacePage: string

  const titles = (items: Item[]): string[] => items.map((item) => item.title)

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedTicketWorld(context, SUFFIX, 'V1HP')
    admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')

    const created = await send(context, world.admin, 'post', '/api/projects', {
      key: 'V1HQ',
      name: 'Projet caché',
    })
    hiddenProject = { id: created.body.id as string, key: 'V1HQ' }
    const workflow = (
      await send(context, world.admin, 'get', `/api/projects/${hiddenProject.id}/workflow`)
    ).body as {
      types: { id: string; name: string }[]
    }
    const hiddenIssue = await send(
      context,
      world.admin,
      'post',
      `/api/projects/${hiddenProject.id}/issues`,
      {
        typeId: workflow.types[0]?.id,
        title: `${WORD} cachée du projet Q`,
      },
    )
    hiddenTicketKey = hiddenIssue.body.key as string
    await createIssue(context, world, world.lead, { title: `${WORD} visible du projet P` })

    openSpace = await newSpace(context, 'V1HS', world.admin)
    hiddenSpace = await newSpace(context, 'V1HT', world.admin)
    openPage = await newPage(context, openSpace.id, `${WORD} page ouverte`, null, world.admin)
    restrictedPage = await newPage(
      context,
      openSpace.id,
      `${WORD} page restreinte`,
      null,
      world.admin,
    )
    restrictedChild = await newPage(
      context,
      openSpace.id,
      `${WORD} enfant de la restreinte`,
      restrictedPage,
      world.admin,
    )
    hiddenSpacePage = await newPage(
      context,
      hiddenSpace.id,
      `${WORD} page de l'espace caché`,
      null,
      world.admin,
    )
    const restricted = await restrict(context, world.admin, restrictedPage, 'view', [
      user(world.admin),
    ])
    expect(restricted.status).toBe(200)
    // Les textes des pages se cherchent dans l'index : on écrit le titre par l'API pour qu'il y soit.
    for (const id of [openPage, restrictedPage, restrictedChild, hiddenSpacePage]) {
      const page = await send(context, world.admin, 'get', `/api/pages/${id}`)
      expect(page.status).toBe(200)
    }

    const account = await seedServiceAccount(context, admin.id, 'hidden')
    await grantToServiceAccount(context, account, 'project-admin', { projectId: world.projectId })
    await grantToServiceAccount(context, account, 'space-admin', { spaceId: openSpace.id })
    token = (await issueToken(context, admin.id, account)).token

    const wide = await seedServiceAccount(context, admin.id, 'hidden-wide')
    await grantToServiceAccount(context, wide, 'project-admin', { projectId: world.projectId })
    await grantToServiceAccount(context, wide, 'project-admin', { projectId: hiddenProject.id })
    narrowedToken = (await issueToken(context, admin.id, wide, { projects: [world.projectId] }))
      .token
  })

  afterAll(async () => {
    await purgeServiceAccounts(context)
    await purgeSpaces(context, ['V1HS', 'V1HT'])
    await purgePeople(context, SUFFIX, ['V1HP', 'V1HQ'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  describe('un projet sans accord pour le compte, même administrateur ailleurs', () => {
    it('est absent des listes et répond comme un projet inconnu', async () => {
      const projects = await v1(context, 'get', '/projects', token)
      expect((projects.body.items as { key: string }[]).map((project) => project.key)).toEqual([
        'V1HP',
      ])

      for (const [hidden, unknown] of [
        [`/projects/${hiddenProject.key}`, '/projects/NOPE'],
        [`/projects/${hiddenProject.id}`, `/projects/${UNKNOWN}`],
        [`/tickets/${hiddenTicketKey}`, '/tickets/NOPE-1'],
        [`/tickets/${hiddenTicketKey}/comments`, '/tickets/NOPE-1/comments'],
        [`/projects/${hiddenProject.key}/versions`, '/projects/NOPE/versions'],
      ] as const) {
        const first = await v1(context, 'get', hidden, token)
        const second = await v1(context, 'get', unknown, token)
        expect(first.status, hidden).toBe(404)
        expect(first.body, hidden).toEqual(second.body)
      }
      const write = await v1(context, 'post', `/projects/${hiddenProject.key}/tickets`, token).send(
        {},
      )
      expect(write.status).toBe(404)
    })

    it('ne fournit aucun ticket dans les listes, les filtres et la recherche', async () => {
      const list = await v1(context, 'get', '/tickets', token)
      expect(titles(list.body.items)).toEqual([`${WORD} visible du projet P`])
      const filtered = await v1(context, 'get', `/tickets?project=${hiddenProject.key}`, token)
      expect(filtered.status).toBe(200)
      expect(filtered.body.items).toEqual([])
      const byId = await v1(
        context,
        'get',
        `/tickets?project=${hiddenProject.id}&project=${world.projectId}`,
        token,
      )
      expect(titles(byId.body.items)).toEqual([`${WORD} visible du projet P`])

      const search = await v1(context, 'get', `/search?q=${WORD}&kind=issue`, token)
      expect(titles(search.body.items)).toEqual([`${WORD} visible du projet P`])
    })

    it('est aussi caché par la restriction aux projets du jeton, pour un compte qui y est administrateur', async () => {
      const projects = await v1(context, 'get', '/projects', narrowedToken)
      expect((projects.body.items as { key: string }[]).map((project) => project.key)).toEqual([
        'V1HP',
      ])
      expect((await v1(context, 'get', `/tickets/${hiddenTicketKey}`, narrowedToken)).status).toBe(
        404,
      )
      const search = await v1(context, 'get', `/search?q=${WORD}&kind=issue`, narrowedToken)
      expect(titles(search.body.items)).toEqual([`${WORD} visible du projet P`])
    })
  })

  describe('un espace autonome sans accord, et une page à lecture restreinte', () => {
    it("sont absents des listes, de l'arbre et de la recherche", async () => {
      const spaces = await v1(context, 'get', '/spaces', token)
      const keys = (spaces.body.items as { key: string }[]).map((space) => space.key)
      expect(keys).toContain('V1HS')
      expect(keys).not.toContain('V1HT')

      const tree = await v1(context, 'get', `/spaces/${openSpace.id}/pages`, token)
      expect(titles(tree.body.items)).toEqual([`${WORD} page ouverte`])

      const search = await v1(context, 'get', `/search?q=${WORD}&kind=page`, token)
      expect(titles(search.body.items)).toEqual([`${WORD} page ouverte`])
    })

    it('répondent 404, comme un identifiant inconnu, pour toute route', async () => {
      const routes: [string, string, object?][] = [
        ['get', `/spaces/${hiddenSpace.id}`],
        ['get', `/spaces/${hiddenSpace.id}/pages`],
        ['post', `/spaces/${hiddenSpace.id}/pages`, { title: 'x' }],
        ['get', `/pages/${hiddenSpacePage}`],
        ['get', `/pages/${restrictedPage}`],
        ['get', `/pages/${restrictedPage}?format=markdown`],
        ['get', `/pages/${restrictedPage}/children`],
        ['get', `/pages/${restrictedPage}/comments`],
        ['post', `/pages/${restrictedPage}/comments`, { body: { type: 'doc', content: [] } }],
        ['patch', `/pages/${restrictedPage}`, { title: 'x' }],
        ['put', `/pages/${restrictedPage}/content`, { content: { type: 'doc', content: [] } }],
        ['post', `/pages/${restrictedPage}/move`, { parentId: null }],
        ['post', `/pages/${restrictedPage}/archive`, {}],
        ['post', `/pages/${restrictedPage}/restore`, {}],
        ['get', `/pages/${restrictedChild}`],
      ]
      for (const [method, path, body] of routes) {
        const response = await v1(context, method as 'get', path, token).send(body ?? {})
        const unknown = await v1(
          context,
          method as 'get',
          path.replace(/[0-9a-f-]{36}/, UNKNOWN),
          token,
        ).send(body ?? {})
        expect(response.status, `${method} ${path}`).toBe(404)
        expect(response.body, `${method} ${path}`).toEqual(unknown.body)
      }
      expect((await v1(context, 'get', `/pages/${openPage}`, token)).status).toBe(200)
    })
  })

  describe("le jeton n'atteint rien hors de l'API publique", () => {
    it.each([
      '/api/admin/projects',
      '/api/admin/service-accounts',
      '/api/admin/users',
      '/api/projects',
      `/api/projects/${'0'.repeat(8)}-0000-7000-8000-000000000001/issues`,
      '/api/spaces',
      '/api/search?q=abc',
      '/api/auth/me',
    ])('%s répond 401 avec un jeton, comme à un anonyme', async (path) => {
      const anonymous = await request(context.server()).get(path)
      const withToken = await request(context.server())
        .get(path)
        .set('Authorization', `Bearer ${token}`)

      expect(withToken.status).toBe(401)
      expect(withToken.body).toEqual(anonymous.body)
    })

    it("ne porte aucune route d'administration sous /api/v1", async () => {
      for (const path of [
        '/admin/projects',
        '/admin/service-accounts',
        '/members',
        '/projects/V1HP/members',
      ]) {
        expect((await v1(context, 'get', path, token)).status, path).toBe(404)
      }
    })
  })
})
