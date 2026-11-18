import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { PageOrphanService } from '../../src/pages/page-orphan.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import {
  FORBIDDEN,
  NOT_FOUND,
  joinSpace,
  newPage,
  newSpace,
  purgeSpaces,
  restrict,
  user,
} from '../support/documents.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@page-orphans.example.test'
const KEYS = ['OR1', 'OR2', 'OR3', 'OR4']
const PROJECT_KEY = 'ORP'

type Orphan = { pageId: string; spaceId: string; spaceKey: string; since: string }

describe('pages orphelines : une restriction que plus personne ne peut lire', () => {
  let context: AccountsContext
  let admin: Person

  beforeAll(async () => {
    context = await createAccountsApp()
    admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
  })

  afterAll(async () => {
    await purgeSpaces(context, KEYS)
    await purgeTickets(context, SUFFIX, [PROJECT_KEY])
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  const orphans = async (): Promise<Orphan[]> =>
    (await send(context, admin, 'get', '/api/admin/page-orphans')).body.pages
  const flagged = async (page: string): Promise<boolean> =>
    (await orphans()).some((entry) => entry.pageId === page)

  /** Un espace avec deux administrateurs, pour pouvoir retirer l'accès de l'un sans refus du dernier administrateur. */
  const fresh = async (key: string, tag: string) => {
    const a1 = await person(context, `a1${tag}${SUFFIX}`)
    const a2 = await person(context, `a2${tag}${SUFFIX}`)
    const u1 = await person(context, `u1${tag}${SUFFIX}`)
    const spaceId = (await newSpace(context, key, a1)).id
    await joinSpace(context, a2, 'space-admin', spaceId)
    await joinSpace(context, u1, 'space-member', spaceId)
    const page = await newPage(context, spaceId, 'Page à restriction', null, a1)

    return { a1, a2, u1, spaceId, page }
  }
  const bindingOf = async (userId: string, scopeId: string): Promise<string> =>
    (
      await context.prisma.roleBinding.findFirstOrThrow({
        where: { principalType: 'user', principalId: userId, scopeId },
      })
    ).id

  it("le retrait d'un accord d'espace réussit toujours ; la page est signalée quand plus aucun lecteur actif ne reste, sans titre ni contenu", async () => {
    const { a1, a2, u1, spaceId, page } = await fresh('OR1', 'sp')
    await restrict(context, a1, page, 'view', [user(a1), user(u1)])
    const removeBinding = async (who: Person) =>
      send(
        context,
        a2,
        'delete',
        `/api/spaces/${spaceId}/members/${await bindingOf(who.id, spaceId)}`,
      )

    const first = await removeBinding(u1)
    expect(first.status).toBe(204)
    expect(await flagged(page)).toBe(false)
    const second = await removeBinding(a1)
    expect(second.status).toBe(204)

    const [entry] = (await orphans()).filter((candidate) => candidate.pageId === page)
    expect(Object.keys(entry as Orphan).sort()).toEqual(['pageId', 'since', 'spaceId', 'spaceKey'])
    expect(entry).toMatchObject({ spaceId, spaceKey: 'OR1' })
    expect(JSON.stringify(await orphans())).not.toMatch(/Page à restriction/)
    expect((await send(context, a2, 'get', `/api/pages/${page}`)).status).toBe(404)
    expect((await send(context, admin, 'get', `/api/pages/${page}`)).status).toBe(404)
  })

  it("lever la restriction d'une page orpheline est audité, avec un motif, et rend la page à son espace", async () => {
    const { a1, a2, u1, spaceId, page } = await fresh('OR2', 'un')
    await restrict(context, a1, page, 'view', [user(a1)])
    await send(
      context,
      a2,
      'delete',
      `/api/spaces/${spaceId}/members/${await bindingOf(a1.id, spaceId)}`,
    )
    expect(await flagged(page)).toBe(true)
    const path = `/api/admin/page-orphans/${page}/unrestrict`

    const shortReason = await send(context, admin, 'post', path, { reason: 'x' })
    const extra = await send(context, admin, 'post', path, { reason: 'motif valable', other: 1 })
    const forbidden = await send(context, u1, 'post', path, { reason: 'motif valable' })
    const lifted = await send(context, admin, 'post', path, { reason: 'Départ du seul lecteur' })
    const again = await send(context, admin, 'post', path, { reason: 'Départ du seul lecteur' })

    expect([
      shortReason.status,
      extra.status,
      forbidden.status,
      lifted.status,
      again.status,
    ]).toEqual([400, 400, 403, 204, 404])
    expect(forbidden.body).toEqual(FORBIDDEN)
    expect(again.body).toEqual(NOT_FOUND)
    expect(await flagged(page)).toBe(false)
    expect((await send(context, u1, 'get', `/api/pages/${page}`)).status).toBe(200)
    const events = await context.prisma.auditEvent.findMany({
      where: { action: 'page.unrestrict', targetId: page },
    })
    expect(events).toHaveLength(1)
    expect(events[0]?.actorId).toBe(admin.id)
    expect(events[0]?.data).toMatchObject({ kind: 'view', reason: 'Départ du seul lecteur' })
  })

  it("la page restreinte à un groupe est signalée quand le dernier membre en sort ; rendre l'accès lève le signalement", async () => {
    const { a1, a2, u1, spaceId, page } = await fresh('OR3', 'gr')
    const group = await send(context, admin, 'post', '/api/admin/groups', {
      name: 'orphelins-groupe',
    })
    const groupId = group.body.id as string
    await send(context, admin, 'post', `/api/admin/groups/${groupId}/members`, { userId: u1.id })
    await restrict(context, a1, page, 'view', [user(a1), { type: 'group', id: groupId }])
    await send(
      context,
      a2,
      'delete',
      `/api/spaces/${spaceId}/members/${await bindingOf(a1.id, spaceId)}`,
    )
    expect(await flagged(page)).toBe(false)

    const removed = await send(
      context,
      admin,
      'delete',
      `/api/admin/groups/${groupId}/members/${u1.id}`,
    )

    expect(removed.status).toBe(204)
    expect(await flagged(page)).toBe(true)
    const since = (await orphans()).find((entry) => entry.pageId === page)?.since
    await send(context, admin, 'post', `/api/admin/groups/${groupId}/members`, { userId: u1.id })
    expect(await flagged(page)).toBe(false)
    await send(context, admin, 'delete', `/api/admin/groups/${groupId}/members/${u1.id}`)
    expect(await flagged(page)).toBe(true)
    expect(since).toBeDefined()
    await send(context, admin, 'delete', `/api/admin/groups/${groupId}`)
  })

  it("la désactivation d'un compte réussit toujours ; elle signale la page dont ce compte était le dernier lecteur actif", async () => {
    const { a1, u1, page } = await fresh('OR4', 'ac')
    await restrict(context, a1, page, 'view', [user(a1), user(u1)])

    const first = await send(context, admin, 'post', `/api/admin/users/${a1.id}/deactivate`)
    expect(first.status).toBe(200)
    expect(await flagged(page)).toBe(false)
    const second = await send(context, admin, 'post', `/api/admin/users/${u1.id}/deactivate`)

    expect(second.status).toBe(200)
    expect(await flagged(page)).toBe(true)
    await send(context, admin, 'post', `/api/admin/users/${u1.id}/reactivate`)
    expect(await flagged(page)).toBe(false)
  })

  describe("base de connaissances d'un projet", () => {
    let world: TicketWorld

    it("retirer les accords de projet des derniers lecteurs signale la page, sans jamais refuser l'opération", async () => {
      world = await seedTicketWorld(context, SUFFIX, PROJECT_KEY)
      await createIssue(context, world, world.member)
      const second = await person(context, `padmin${SUFFIX}`)
      await grantRole(
        context.prisma,
        { type: 'user', id: second.id },
        'project-admin',
        world.projectId,
      )
      await context.valkey.client.incr('jalon:authz:version')
      const kb = (
        await context.prisma.space.findUniqueOrThrow({ where: { projectId: world.projectId } })
      ).id
      const page = await newPage(context, kb, 'Page du projet', null, world.admin)
      await restrict(context, world.admin, page, 'view', [user(world.admin), user(world.member)])
      const removeOf = async (who: Person) =>
        send(
          context,
          second,
          'delete',
          `/api/projects/${world.projectId}/members/${await bindingOf(who.id, world.projectId)}`,
        )

      const first = await removeOf(world.member)
      expect(first.status).toBe(204)
      expect(await flagged(page)).toBe(false)
      const last = await removeOf(world.admin)

      expect(last.status).toBe(204)
      expect(await flagged(page)).toBe(true)
      expect(
        await context.app
          .get(PageOrphanService)
          .list()
          .then((rows) => rows.map((row) => row.spaceKey)),
      ).toContain(PROJECT_KEY)
    })
  })
})
