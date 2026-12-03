import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call } from '../support/admin.js'
import { send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { ticket } from '../support/planning.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@export.example.test'

/** Le contenu de la réponse en octets : un décodage par défaut retirerait la marque d'ordre des octets. */
const binary = (
  res: NodeJS.EventEmitter,
  done: (error: Error | null, body: Buffer) => void,
): void => {
  const chunks: Buffer[] = []
  res.on('data', (chunk: Buffer) => chunks.push(chunk))
  res.on('end', () => done(null, Buffer.concat(chunks)))
}

/** Les lignes d'un CSV simple : sans guillemets autour des retours à la ligne, ce que ces tests écrivent. */
const rows = (text: string): string[][] =>
  text
    .replace(/^\uFEFF/, '')
    .split('\r\n')
    .filter((line) => line !== '')
    .map((line) => line.split(','))

describe('export de la liste des tickets', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, ['EXP'])
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'EXP')
  }
  const download = async (query = '', who: Person = world.lead) => {
    const response = await call(context, 'get', `${world.base}/exports/issues${query}`, who.cookie)
      .buffer(true)
      .parse(binary as never)

    return { response, text: Buffer.isBuffer(response.body) ? response.body.toString('utf8') : '' }
  }

  it('sert un CSV UTF-8 avec marque d ordre des octets, les colonnes fixes et le nom du fichier', async () => {
    await seed()
    await ticket(context, world, { title: 'Écrire le plan', dueDate: '2027-03-01', points: 3 })

    const { response, text } = await download()

    expect(response.status).toBe(200)
    expect(response.headers['content-type']).toContain('text/csv')
    expect(response.headers['content-disposition']).toMatch(
      /^attachment; filename="EXP-tickets-\d{4}-\d{2}-\d{2}\.csv"/,
    )
    expect(response.headers['cache-control']).toBe('private, no-store')
    expect(Buffer.from(text).subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]))
    const [header, first] = rows(text)
    expect(header?.slice(0, 8)).toEqual([
      'key',
      'parent',
      'type',
      'status',
      'status_category',
      'priority',
      'title',
      'description',
    ])
    expect(first?.slice(0, 7)).toEqual([
      'EXP-1',
      '',
      'Tâche',
      'À faire',
      'todo',
      'medium',
      'Écrire le plan',
    ])
    expect(first).toContain('2027-03-01')
    expect(first).toContain('3')
    expect(first?.some((cell) => /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(cell))).toBe(true)
  })

  it('suit le filtre et le tri de la liste, sous-tâches comprises avec leur clé de parent', async () => {
    await seed()
    const parent = await ticket(context, world, { title: 'Parent', priority: 'high' })
    await ticket(context, world, { title: 'Autre', priority: 'low' })
    await createIssue(context, world, world.lead, {
      typeId: world.types['Sous-tâche'],
      parentId: parent.id,
      title: 'Sous',
    })

    const all = await download('?sort=number&order=asc')
    const high = await download('?priority=high')
    const hidden = await download('?sort=number&order=asc&subtasks=false')

    expect(
      rows(all.text)
        .slice(1)
        .map((row) => [row[0], row[1]]),
    ).toEqual([
      ['EXP-1', ''],
      ['EXP-2', ''],
      ['EXP-3', 'EXP-1'],
    ])
    expect(
      rows(high.text)
        .slice(1)
        .map((row) => row[0]),
    ).toEqual(['EXP-1'])
    expect(
      rows(hidden.text)
        .slice(1)
        .map((row) => row[0]),
    ).toEqual(['EXP-1', 'EXP-2'])
  })

  it('neutralise les valeurs qui commenceraient une formule, et protège les virgules et les guillemets', async () => {
    await seed()
    await ticket(context, world, { title: '=SUM(A1:A2)' })
    await ticket(context, world, { title: '+1 plus', labels: ['-x'] })
    await ticket(context, world, { title: '@cmd' })
    await ticket(context, world, { title: 'Un "titre", avec virgule' })

    const { text } = await download('?sort=number&order=asc')

    const body = text.replace(/^\uFEFF/, '')
    expect(body).toContain(",'=SUM(A1:A2),")
    expect(body).toContain(",'+1 plus,")
    expect(body).toContain(",'-x,")
    expect(body).toContain(",'@cmd,")
    expect(body).toContain('"Un ""titre"", avec virgule"')
    expect(body.match(/,[=+\-@]/g)).toBeNull()
  })

  it('ajoute les champs personnalisés du projet en colonnes', async () => {
    await seed()
    const field = (
      await send(context, world.admin, 'post', `${world.base}/fields`, {
        name: 'Équipe',
        kind: 'text',
      })
    ).body
    await ticket(context, world, { title: 'Avec champ', custom: { [field.key]: 'Alpha' } })

    const { text } = await download()

    const [header, first] = rows(text)
    expect(header?.at(-1)).toBe(`cf.${field.key}`)
    expect(first?.at(-1)).toBe('Alpha')
  })

  it('sert aussi du JSON, avec les mêmes colonnes et le total', async () => {
    await seed()
    await ticket(context, world, { title: 'Un' })
    await ticket(context, world, { title: 'Deux' })

    const { response, text } = await download('?format=json&sort=number&order=asc')

    expect(response.headers['content-type']).toContain('application/json')
    expect(response.headers['content-disposition']).toContain('.json"')
    const parsed = JSON.parse(text) as { total: number; issues: { key: string; title: string }[] }
    expect(parsed.total).toBe(2)
    expect(parsed.issues.map((issue) => [issue.key, issue.title])).toEqual([
      ['EXP-1', 'Un'],
      ['EXP-2', 'Deux'],
    ])
  })

  it('est une lecture auditée : qui, quel filtre, combien de lignes', async () => {
    await seed()
    await ticket(context, world, { title: 'Un', priority: 'high' })
    await ticket(context, world, { title: 'Deux' })

    await download('?priority=high')

    const events = await context.prisma.auditEvent.findMany({
      where: { action: 'issue.export', targetId: world.projectId },
    })
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      actorId: world.lead.id,
      data: { format: 'csv', rows: 1, filter: { priority: 'high' } },
    })
  })

  it('refuse au-delà du plafond avec un message clair, et ne sert que ce que la liste sert', async () => {
    await seed()
    const status = await context.prisma.issueStatus.findFirstOrThrow({
      where: { projectId: world.projectId, category: 'todo' },
    })
    await context.prisma.issue.createMany({
      data: Array.from({ length: 10_001 }, (_, index) => ({
        projectId: world.projectId,
        number: index + 1,
        typeId: world.types['Tâche'],
        statusId: status.id,
        title: `Masse ${index}`,
      })),
    })

    const refused = await download()
    const narrowed = await download('?q=Masse 9999')

    expect(refused.response.status).toBe(409)
    expect(JSON.parse(refused.text)).toMatchObject({
      reason: 'export_too_large',
      total: 10_001,
      max: 10_000,
    })
    expect(narrowed.response.status).toBe(200)
    expect(rows(narrowed.text).length).toBeGreaterThan(1)
  })

  it('refuse un format ou un filtre inconnu (400), un inconnu du projet (404), et sert un lecteur', async () => {
    await seed()
    await ticket(context, world, { title: 'Un' })

    const format = await download('?format=xls')
    const filter = await download('?colour=red')
    const outsider = await download('', world.outsider)
    const viewer = await download('', world.viewer)

    expect([format.response.status, filter.response.status, outsider.response.status]).toEqual([
      400, 400, 404,
    ])
    expect(viewer.response.status).toBe(200)
  })
})
