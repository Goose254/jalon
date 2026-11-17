import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { finish, history, readTicket, ticket } from '../support/planning.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@versions.example.test'
const KEYS = ['VER']
const UNKNOWN = '00000000-0000-7000-8000-000000000009'

describe('planification : versions', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
    await purgeTickets(context, SUFFIX, KEYS)
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'VER')
  }
  const path = (suffix = ''): string => `${world.base}/versions${suffix}`
  const asLead = (method: 'get' | 'post' | 'patch' | 'delete', suffix: string, body?: object) =>
    send(context, world.lead, method, path(suffix), body)
  const version = async (
    name: string,
    extra: object = {},
  ): Promise<{ id: string; name: string }> => {
    const created = await asLead('post', '', { name, ...extra })
    if (created.status !== 201) {
      throw new Error(`Version de test refusée : ${created.status}`)
    }

    return created.body
  }
  const put = async (number: number, fixVersionId: string | null) =>
    send(context, world.admin, 'patch', `${world.base}/issues/${number}`, {
      version: (await readTicket(context, world, number)).version,
      fixVersionId,
    })
  const audits = async (): Promise<string[]> =>
    (
      await context.prisma.auditEvent.findMany({
        where: {
          action: { startsWith: 'version.' },
          data: { path: ['projectId'], equals: world.projectId },
        },
        orderBy: { createdAt: 'asc' },
        select: { action: true },
      })
    ).map((row) => row.action)

  it('crée, règle et liste des versions ; le nom est unique à la casse près (409 name_taken)', async () => {
    await seed()

    const created = await asLead('post', '', {
      name: 'v1.0',
      description: 'Première',
      startDate: '2027-01-01',
      releaseDate: '2027-02-01',
    })
    const twin = await asLead('post', '', { name: 'V1.0' })
    const other = await version('v2.0')
    const clash = await asLead('patch', `/${other.id}`, { name: 'V1.0' })
    const renamed = await asLead('patch', `/${other.id}`, { name: 'v2.1', releaseDate: null })
    const listed = await asLead('get', '')

    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      name: 'v1.0',
      state: 'unreleased',
      startDate: '2027-01-01',
      releaseDate: '2027-02-01',
      totals: { issues: 0, points: 0 },
    })
    expect([twin.status, twin.body.reason]).toEqual([409, 'name_taken'])
    expect([clash.status, clash.body.reason]).toEqual([409, 'name_taken'])
    expect(renamed.body).toMatchObject({ name: 'v2.1', releaseDate: null })
    expect(listed.body.versions.map((entry: { name: string }) => entry.name)).toEqual([
      'v1.0',
      'v2.1',
    ])
    expect(await audits()).toEqual(['version.create', 'version.create', 'version.update'])
  })

  it('sans project.versions.manage, rien ne se gère ; la lecture reste ouverte', async () => {
    await seed()
    const one = await version('v1')

    for (const who of [world.member, world.viewer]) {
      const responses = await Promise.all([
        send(context, who, 'post', path(), { name: 'X' }),
        send(context, who, 'patch', path(`/${one.id}`), { name: 'X' }),
        send(context, who, 'post', path(`/${one.id}/release`), {}),
        send(context, who, 'post', path(`/${one.id}/archive`)),
        send(context, who, 'delete', path(`/${one.id}`)),
        send(context, who, 'get', path()),
      ])
      expect(responses.map((response) => response.status)).toEqual([403, 403, 403, 403, 403, 200])
    }
  })

  it('un ticket reçoit une version corrigée (historique), un ticket de la version se compte en points', async () => {
    await seed()
    const one = await version('v1')
    const a = await ticket(context, world, { title: 'A', points: 5 })
    const b = await ticket(context, world, { title: 'B', points: 3, fixVersionId: one.id })

    const set = await put(a.number, one.id)
    await finish(context, world, b.number)
    const listed = await asLead('get', '')

    expect(set.body.fixVersion).toEqual({ id: one.id, name: 'v1', state: 'unreleased' })
    expect((await history(context, world, a.number)).at(-1)).toMatchObject({
      field: 'fixVersion',
      before: null,
      after: { id: one.id, name: 'v1' },
    })
    expect(listed.body.versions[0].totals).toEqual({
      issues: 2,
      points: 8,
      doneIssues: 1,
      donePoints: 3,
    })
    expect((await put(a.number, UNKNOWN)).status).toBe(400)
  })

  it('livre une version : date donnée ou du jour, et il faut dire quoi faire des tickets non terminés', async () => {
    await seed()
    const one = await version('v1')
    const a = await ticket(context, world, { title: 'A', fixVersionId: one.id })

    const ask = await asLead('post', `/${one.id}/release`, {})
    const incomplete = await asLead('post', `/${one.id}/release`, { unfinished: 'move' })
    await finish(context, world, a.number)
    const released = await asLead('post', `/${one.id}/release`, {})
    const again = await asLead('post', `/${one.id}/release`, {})
    const dated = await version('v2')
    const withDate = await asLead('post', `/${dated.id}/release`, { releaseDate: '2027-05-05' })

    expect([ask.status, ask.body.reason]).toEqual([409, 'unfinished_tickets'])
    expect(incomplete.status).toBe(400)
    expect(released.body).toMatchObject({
      state: 'released',
      releaseDate: new Date().toISOString().slice(0, 10),
    })
    expect(released.body.releasedAt).toEqual(expect.any(String))
    expect([again.status, again.body.reason]).toEqual([409, 'version_state'])
    expect(withDate.body).toMatchObject({ state: 'released', releaseDate: '2027-05-05' })
    expect(await audits()).toContain('version.release')
  })

  it('livrer garde, déplace ou efface la version des tickets non terminés, dans la même transaction', async () => {
    await seed()
    const keep = await version('keep')
    const move = await version('move')
    const clear = await version('clear')
    const target = await version('cible')
    const k = await ticket(context, world, { title: 'K', fixVersionId: keep.id })
    const m = await ticket(context, world, { title: 'M', fixVersionId: move.id })
    const c = await ticket(context, world, { title: 'C', fixVersionId: clear.id })

    const kept = await asLead('post', `/${keep.id}/release`, { unfinished: 'keep' })
    const moved = await asLead('post', `/${move.id}/release`, {
      unfinished: 'move',
      moveToVersionId: target.id,
    })
    const cleared = await asLead('post', `/${clear.id}/release`, { unfinished: 'clear' })
    const toReleased = await asLead('post', `/${target.id}/release`, { unfinished: 'keep' })

    expect([kept.status, moved.status, cleared.status, toReleased.status]).toEqual([
      200, 200, 200, 200,
    ])
    expect((await readTicket(context, world, k.number)).fixVersion).toMatchObject({
      id: keep.id,
      state: 'released',
    })
    expect((await readTicket(context, world, m.number)).fixVersion).toMatchObject({ id: target.id })
    expect((await readTicket(context, world, c.number)).fixVersion).toBeNull()
    expect((await history(context, world, m.number)).at(-1)).toMatchObject({
      field: 'fixVersion',
      before: { id: move.id, name: 'move' },
      after: { id: target.id, name: 'cible' },
    })
  })

  it("livrer vers une version livrée ou inconnue est refusé, et rien n'a bougé", async () => {
    await seed()
    const one = await version('v1')
    const done = await version('done')
    await asLead('post', `/${done.id}/release`, {})
    const a = await ticket(context, world, { title: 'A', fixVersionId: one.id })

    const released = await asLead('post', `/${one.id}/release`, {
      unfinished: 'move',
      moveToVersionId: done.id,
    })
    const unknown = await asLead('post', `/${one.id}/release`, {
      unfinished: 'move',
      moveToVersionId: UNKNOWN,
    })
    const self = await asLead('post', `/${one.id}/release`, {
      unfinished: 'move',
      moveToVersionId: one.id,
    })

    expect([released.status, released.body.reason]).toEqual([409, 'version_state'])
    expect([unknown.status, self.status]).toEqual([400, 400])
    expect((await readTicket(context, world, a.number)).fixVersion).toMatchObject({
      id: one.id,
      state: 'unreleased',
    })
  })

  it('une version archivée ne reçoit plus de ticket et ne se règle plus ; archiver deux fois est refusé', async () => {
    await seed()
    const one = await version('v1')
    const a = await ticket(context, world, { title: 'A' })

    const archived = await asLead('post', `/${one.id}/archive`)
    const again = await asLead('post', `/${one.id}/archive`)
    const edit = await asLead('patch', `/${one.id}`, { name: 'v1b' })
    const assign = await put(a.number, one.id)
    const create = await send(context, world.admin, 'post', `${world.base}/issues`, {
      typeId: world.types['Tâche'],
      title: 'B',
      fixVersionId: one.id,
    })

    expect(archived.body.state).toBe('archived')
    expect([again.status, again.body.reason]).toEqual([409, 'version_state'])
    expect(edit.status).toBe(409)
    expect([assign.status, assign.body.reason]).toEqual([409, 'version_archived'])
    expect([create.status, create.body.reason]).toEqual([409, 'version_archived'])
    expect(await audits()).toContain('version.archive')
  })

  it('supprimer est refusé tant que des tickets la portent (409 version_in_use), puis permis', async () => {
    await seed()
    const one = await version('v1')
    const a = await ticket(context, world, { title: 'A', fixVersionId: one.id })

    const busy = await asLead('delete', `/${one.id}`)
    await put(a.number, null)
    const removed = await asLead('delete', `/${one.id}`)
    const gone = await asLead('delete', `/${one.id}`)

    expect([busy.status, busy.body.reason]).toEqual([409, 'version_in_use'])
    expect([removed.status, gone.status]).toEqual([204, 404])
    expect(await audits()).toContain('version.delete')
  })

  it("liste les tickets d'une version par pages dans l'ordre du rang, et le résumé par type avec le statut", async () => {
    await seed()
    const one = await version('v1')
    const story = await ticket(context, world, {
      title: 'Histoire',
      typeId: world.types.Story,
      fixVersionId: one.id,
      points: 2,
    })
    const task = await ticket(context, world, { title: 'Tâche', fixVersionId: one.id })
    const bug = await ticket(context, world, {
      title: 'Bug',
      typeId: world.types.Bug,
      fixVersionId: one.id,
    })
    await ticket(context, world, { title: 'Hors version' })
    await finish(context, world, bug.number)

    const first = await asLead('get', `/${one.id}/issues?limit=2`)
    const second = await asLead('get', `/${one.id}/issues?limit=2&cursor=${first.body.nextCursor}`)
    const bad = await asLead('get', `/${one.id}/issues?cursor=nimporte`)
    const summary = await asLead('get', `/${one.id}/summary`)
    const unknown = await asLead('get', `/${UNKNOWN}/summary`)

    expect(first.body.issues.map((row: { number: number }) => row.number)).toEqual([
      story.number,
      task.number,
    ])
    expect([
      first.body.total,
      second.body.issues.map((row: { number: number }) => row.number),
      second.body.nextCursor,
    ]).toEqual([3, [bug.number], null])
    expect(bad.status).toBe(400)
    expect(
      summary.body.groups.map((group: { type: { name: string } }) => group.type.name).sort(),
    ).toEqual(['Bug', 'Story', 'Tâche'])
    const bugs = summary.body.groups.find(
      (group: { type: { name: string } }) => group.type.name === 'Bug',
    )
    expect(bugs).toMatchObject({
      total: 1,
      beyond: 0,
      issues: [{ key: `VER-${bug.number}`, status: { name: 'Terminé', category: 'done' } }],
    })
    expect(unknown.status).toBe(404)
  })
})
