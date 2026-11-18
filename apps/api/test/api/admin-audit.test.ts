import { randomBytes } from 'node:crypto'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, signedIn } from '../support/admin.js'
import type { SignedIn } from '../support/admin.js'
import { flushTestValkey } from '../support/valkey-test.js'

const DELETED_ACTOR = '00000000-0000-7000-8000-0000000000aa'
const T0 = Date.parse('2026-01-10T10:00:00.000Z')

type EventBody = { id: string; action: string; actor: { email: string } | null; createdAt: string }

describe("administration : journal d'audit", () => {
  let context: AccountsContext
  /** Le journal ne s'efface pas : chaque test écrit dans sa propre catégorie. */
  let category = ''

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  beforeEach(() => {
    category = `t${randomBytes(6)
      .toString('hex')
      .replace(/[0-9]/g, (digit) => 'ghijklmnop'[Number(digit)] ?? 'z')}`
  })

  afterEach(async () => {
    await context.prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
    await flushTestValkey(context.valkey.client)
  })

  /** Cinq événements `<categorie>.*`, dont trois à la même milliseconde ; le plus ancien a un auteur supprimé. */
  const seedEvents = async (admin: SignedIn): Promise<void> => {
    const rows = [
      { action: `${category}.a`, at: 0, actorId: DELETED_ACTOR },
      { action: `${category}.b`, at: 1000, actorId: admin.userId },
      { action: `${category}.c`, at: 2000, actorId: admin.userId },
      { action: `${category}.d`, at: 2000, actorId: admin.userId },
      { action: `${category}.e`, at: 2000, actorId: admin.userId },
    ]
    for (const row of rows) {
      await context.prisma.auditEvent.create({
        data: { action: row.action, actorId: row.actorId, createdAt: new Date(T0 + row.at) },
      })
    }
  }

  const page = (admin: SignedIn, query: string) =>
    call(context, 'get', `/api/admin/audit-events?category=${category}${query}`, admin.session)

  it('lit le journal du plus récent au plus ancien avec un curseur stable, sans perte ni doublon', async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    await seedEvents(admin)
    const expected = (
      await context.prisma.auditEvent.findMany({
        where: { action: { startsWith: `${category}.` } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      })
    ).map((row) => row.id)

    const seen: string[] = []
    let cursor: string | null = null
    let pages = 0
    do {
      const response = await page(admin, `&limit=2${cursor === null ? '' : `&cursor=${cursor}`}`)
      expect(response.status).toBe(200)
      seen.push(...response.body.events.map((event: EventBody) => event.id))
      cursor = response.body.nextCursor
      pages += 1
    } while (cursor !== null)

    expect(seen).toEqual(expected)
    expect(pages).toBe(3)
  })

  it("résout l'auteur à la lecture : nom et adresse, null pour un compte supprimé", async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    await seedEvents(admin)

    const response = await page(admin, '')
    const byAction = Object.fromEntries(
      response.body.events.map((event: EventBody) => [event.action, event]),
    )

    expect(byAction[`${category}.b`].actor).toEqual({
      id: admin.userId,
      displayName: 'Camille Test',
      email: 'admin@example.test',
      kind: 'person',
    })
    expect(byAction[`${category}.a`].actor).toBeNull()
    expect(Object.keys(byAction[`${category}.b`]).sort()).toEqual([
      'action',
      'actor',
      'createdAt',
      'data',
      'id',
      'ip',
      'targetId',
      'targetType',
    ])
  })

  it('filtre par période (from inclus, to exclu) et par catégorie', async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    await seedEvents(admin)

    const period = await page(
      admin,
      `&from=${new Date(T0 + 1000).toISOString()}&to=${new Date(T0 + 2000).toISOString()}`,
    )
    const other = await call(
      context,
      'get',
      '/api/admin/audit-events?category=auth&to=2026-01-11T00:00:00.000Z',
      admin.session,
    )

    expect(period.body.events.map((event: EventBody) => event.action)).toEqual([`${category}.b`])
    expect(period.body.nextCursor).toBeNull()
    expect(other.body.events).toEqual([])
  })

  it('plafonne la page à 100 et refuse les filtres invalides (400)', async () => {
    const admin = await signedIn(context, 'admin@example.test', true)

    const statuses = [
      '?limit=101',
      '?limit=0',
      '?limit=abc',
      '?cursor=pas-un-curseur',
      '?category=Auth;drop',
      '?from=hier',
      '?to=2026-13-45',
    ].map(
      async (query) =>
        (await call(context, 'get', `/api/admin/audit-events${query}`, admin.session)).status,
    )
    const ok = await call(context, 'get', '/api/admin/audit-events?limit=100', admin.session)

    expect(await Promise.all(statuses)).toEqual([400, 400, 400, 400, 400, 400, 400])
    expect(ok.status).toBe(200)
  })

  it('applique 50 lignes par défaut', async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    await context.prisma.auditEvent.createMany({
      data: Array.from({ length: 55 }, () => ({ action: `${category}.bulk` })),
    })

    const response = await page(admin, '')

    expect(response.body.events).toHaveLength(50)
    expect(response.body.nextCursor).not.toBeNull()
  })
})
