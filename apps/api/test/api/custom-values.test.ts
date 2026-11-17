import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@custom.example.test'
const KEYS = ['CVA', 'CVB']

type Field = {
  id: string
  key: string
  options: { id: string; label: string; archived: boolean }[]
}
type Change = { field: string; before: unknown; after: unknown }

describe('champs personnalisés : valeurs sur les tickets', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'CVA')
  }
  const manage = async (method: 'post' | 'patch', suffix: string, body?: object) =>
    send(context, world.admin, method, `${world.base}/fields${suffix}`, body)
  /** Crée un champ et, pour les genres à choix, ses options. */
  const field = async (
    name: string,
    kind: string,
    extra: Record<string, unknown> = {},
    options: string[] = [],
  ): Promise<Field> => {
    let body = (await manage('post', '', { name, kind, ...extra })).body as Field
    for (const label of options) {
      body = (await manage('post', `/${body.id}/options`, { label })).body
    }

    return body
  }
  const issuePath = (number: number, suffix = ''): string =>
    `${world.base}/issues/${number}${suffix}`
  const patch = (number: number, body: Record<string, unknown>, who = world.admin) =>
    send(context, who, 'patch', issuePath(number), body)
  const history = async (number: number): Promise<Change[]> =>
    (await send(context, world.admin, 'get', issuePath(number, '/history'))).body.changes
  const stored = async (number: number): Promise<unknown> =>
    (
      await context.prisma.issue.findFirstOrThrow({
        where: { projectId: world.projectId, number },
        select: { custom: true },
      })
    ).custom

  describe('création et validation', () => {
    it('range les valeurs de chaque genre et les sert par clé, les choix avec leur libellé', async () => {
      await seed()
      const colors = await field('Couleur', 'select', {}, ['Rouge', 'Bleu'])
      const tags = await field('Tags', 'multi_select', {}, ['Un', 'Deux', 'Trois'])
      await field('Note', 'text')
      await field('Détail', 'long_text')
      await field('Budget', 'number')
      await field('Livraison', 'date')

      const created = await createIssue(context, world, world.member, {
        custom: {
          couleur: colors.options[1]?.id,
          tags: [tags.options[0]?.id, tags.options[2]?.id],
          note: 'Une note',
          detail: 'Un long texte',
          budget: 12.5,
          livraison: '2027-02-28',
        },
      })

      expect(created.status).toBe(201)
      expect(created.body.custom).toEqual({
        couleur: { id: colors.options[1]?.id, label: 'Bleu' },
        tags: [
          { id: tags.options[0]?.id, label: 'Un' },
          { id: tags.options[2]?.id, label: 'Trois' },
        ],
        note: 'Une note',
        detail: 'Un long texte',
        budget: 12.5,
        livraison: '2027-02-28',
      })
      const read = await send(context, world.member, 'get', issuePath(created.body.number))
      expect(read.body.custom).toEqual(created.body.custom)
      expect(await stored(created.body.number)).toMatchObject({
        couleur: colors.options[1]?.id,
        tags: [tags.options[0]?.id, tags.options[2]?.id],
      })
    })

    it('refuse une valeur qui ne convient pas au genre du champ', async () => {
      await seed()
      const colors = await field('Couleur', 'select', {}, ['Rouge', 'Bleu'])
      const tags = await field('Tags', 'multi_select', {}, ['Un', 'Deux'])
      await field('Note', 'text')
      await field('Détail', 'long_text')
      await field('Budget', 'number')
      await field('Livraison', 'date')
      const archived = colors.options[0]
      await manage('post', `/${colors.id}/options/${archived?.id}/archive`)
      const other = await field('Autre', 'select', {}, ['Vert'])

      const invalid: Record<string, unknown>[] = [
        { note: 12 },
        { note: '' },
        { note: 'x'.repeat(501) },
        { detail: 'x'.repeat(20_001) },
        { detail: ['a'] },
        { budget: '12' },
        { budget: true },
        { livraison: '2027-02-30' },
        { livraison: '28/02/2027' },
        { livraison: 20270228 },
        { couleur: 'pas-un-id' },
        { couleur: other.options[0]?.id },
        { couleur: archived?.id },
        { couleur: [colors.options[1]?.id] },
        { tags: tags.options[0]?.id },
        { tags: [tags.options[0]?.id, tags.options[0]?.id] },
        { tags: [other.options[0]?.id] },
        { tags: Array.from({ length: 51 }, () => tags.options[0]?.id) },
        { inconnu: 'x' },
        { note: { a: 1 } },
      ]
      for (const custom of invalid) {
        const response = await createIssue(context, world, world.member, { custom })
        expect(response.status, JSON.stringify(custom)).toBe(400)
      }
      expect(await context.prisma.issue.count({ where: { projectId: world.projectId } })).toBe(0)
    })

    it('accepte les bornes : 500 et 20 000 caractères, 50 choix distincts, zéro', async () => {
      await seed()
      const tags = await field('Tags', 'multi_select')
      for (let index = 0; index < 50; index += 1) {
        await manage('post', `/${tags.id}/options`, { label: `Choix ${index}` })
      }
      const options = (
        (await send(context, world.admin, 'get', `${world.base}/fields`)).body.fields[0] as Field
      ).options
      await field('Note', 'text')
      await field('Détail', 'long_text')
      await field('Budget', 'number')

      const created = await createIssue(context, world, world.member, {
        custom: {
          note: 'x'.repeat(500),
          detail: 'y'.repeat(20_000),
          budget: 0,
          tags: options.map((option) => option.id),
        },
      })

      expect(created.status).toBe(201)
      expect(created.body.custom.budget).toBe(0)
      expect(created.body.custom.tags).toHaveLength(50)
    })

    it('exige à la création les champs obligatoires qui concernent le type, pas les autres', async () => {
      await seed()
      await field('Client', 'text', { required: true })
      await field('Version', 'text', { required: true, typeIds: [world.types.Bug] })
      await field('Archivé', 'text', { required: true })
      const archivable = (await send(context, world.admin, 'get', `${world.base}/fields`)).body
        .fields[2] as Field
      await manage('post', `/${archivable.id}/archive`)

      const missing = await createIssue(context, world, world.member)
      const missingBug = await createIssue(context, world, world.member, {
        typeId: world.types.Bug,
        custom: { client: 'ACME' },
      })
      const task = await createIssue(context, world, world.member, { custom: { client: 'ACME' } })
      const bug = await createIssue(context, world, world.member, {
        typeId: world.types.Bug,
        custom: { client: 'ACME', version: '1.0' },
      })

      expect([missing.status, missingBug.status, task.status, bug.status]).toEqual([
        400, 400, 201, 201,
      ])
      expect(task.body.custom).toEqual({ client: 'ACME' })
    })

    it('refuse un champ qui ne concerne pas le type du ticket et un champ archivé', async () => {
      await seed()
      await field('Version', 'text', { typeIds: [world.types.Bug] })
      const old = await field('Ancien', 'text')
      await manage('post', `/${old.id}/archive`)

      const wrongType = await createIssue(context, world, world.member, {
        custom: { version: '1.0' },
      })
      const archived = await createIssue(context, world, world.member, {
        custom: { ancien: 'x' },
      })
      const ok = await createIssue(context, world, world.member, {
        typeId: world.types.Bug,
        custom: { version: '1.0' },
      })

      expect([wrongType.status, archived.status, ok.status]).toEqual([400, 400, 201])
    })

    it('écrit une ligne d historique par champ à la création, avec les libellés', async () => {
      await seed()
      const colors = await field('Couleur', 'select', {}, ['Rouge'])
      await field('Note', 'text')

      const created = await createIssue(context, world, world.member, {
        custom: { couleur: colors.options[0]?.id, note: 'Hello' },
      })

      const rows = (await history(created.body.number)).filter((row) =>
        row.field.startsWith('custom:'),
      )
      expect(rows).toEqual([
        expect.objectContaining({
          field: 'custom:couleur',
          before: null,
          after: { id: colors.options[0]?.id, label: 'Rouge' },
        }),
        expect.objectContaining({ field: 'custom:note', before: null, after: 'Hello' }),
      ])
    })
  })

  describe('modification', () => {
    it('fusionne : seules les clés présentes changent, null efface, une ligne d historique par champ changé', async () => {
      await seed()
      const colors = await field('Couleur', 'select', {}, ['Rouge', 'Bleu'])
      await field('Note', 'text')
      await field('Budget', 'number')
      const created = await createIssue(context, world, world.member, {
        custom: { couleur: colors.options[0]?.id, note: 'A', budget: 5 },
      })
      const { number } = created.body

      const changed = await patch(number, {
        version: 1,
        custom: { couleur: colors.options[1]?.id, note: null, budget: 5 },
      })

      expect(changed.status).toBe(200)
      expect(changed.body.version).toBe(2)
      expect(changed.body.custom).toEqual({
        couleur: { id: colors.options[1]?.id, label: 'Bleu' },
        budget: 5,
      })
      expect(await stored(number)).toEqual({ couleur: colors.options[1]?.id, budget: 5 })
      const rows = (await history(number)).filter((row) => row.field.startsWith('custom:'))
      expect(rows.slice(-2)).toEqual([
        expect.objectContaining({
          field: 'custom:couleur',
          before: { id: colors.options[0]?.id, label: 'Rouge' },
          after: { id: colors.options[1]?.id, label: 'Bleu' },
        }),
        expect.objectContaining({ field: 'custom:note', before: 'A', after: null }),
      ])
    })

    it('ne change rien et ne monte pas la version quand les valeurs sont les mêmes', async () => {
      await seed()
      await field('Note', 'text')
      const created = await createIssue(context, world, world.member, { custom: { note: 'A' } })

      const same = await patch(created.body.number, { version: 1, custom: { note: 'A' } })
      const empty = await patch(created.body.number, { version: 1, custom: {} })

      expect([same.body.version, empty.body.version]).toEqual([1, 1])
    })

    it('un champ obligatoire ne s efface pas ; un champ archivé ne s écrit pas et garde sa valeur', async () => {
      await seed()
      const required = await field('Client', 'text', { required: true })
      const note = await field('Note', 'text')
      const created = await createIssue(context, world, world.member, {
        custom: { client: 'ACME', note: 'A' },
      })
      const { number } = created.body
      await manage('post', `/${note.id}/archive`)

      const cleared = await patch(number, { version: 1, custom: { client: null } })
      const write = await patch(number, { version: 1, custom: { note: 'B' } })
      const read = await send(context, world.member, 'get', issuePath(number))
      await manage('post', `/${note.id}/restore`)
      const restored = await send(context, world.member, 'get', issuePath(number))

      expect([cleared.status, write.status]).toEqual([400, 400])
      expect(required.key).toBe('client')
      expect(read.body.custom).toEqual({ client: 'ACME' })
      expect(await stored(number)).toEqual({ client: 'ACME', note: 'A' })
      expect(restored.body.custom).toEqual({ client: 'ACME', note: 'A' })
    })

    it('un choix archivé garde son libellé à la lecture, mais ne se choisit plus', async () => {
      await seed()
      const colors = await field('Couleur', 'select', {}, ['Rouge', 'Bleu'])
      const created = await createIssue(context, world, world.member, {
        custom: { couleur: colors.options[0]?.id },
      })
      await manage('post', `/${colors.id}/options/${colors.options[0]?.id}/archive`)

      const read = await send(context, world.member, 'get', issuePath(created.body.number))
      const again = await patch(created.body.number, {
        version: 1,
        custom: { couleur: colors.options[0]?.id },
      })

      expect(read.body.custom.couleur).toEqual({ id: colors.options[0]?.id, label: 'Rouge' })
      expect(again.status).toBe(400)
    })

    it('suit le droit de modifier le ticket : refus pour un lecteur et pour un tiers, accord pour le déclarant', async () => {
      await seed()
      await field('Note', 'text')
      const created = await createIssue(context, world, world.member)
      const { number } = created.body

      const viewer = await patch(number, { version: 1, custom: { note: 'x' } }, world.viewer)
      const other = await patch(number, { version: 1, custom: { note: 'x' } }, world.otherMember)
      const own = await patch(number, { version: 1, custom: { note: 'x' } }, world.member)
      const lead = await patch(number, { version: 2, custom: { note: 'y' } }, world.lead)

      expect([viewer.status, other.status, own.status, lead.status]).toEqual([403, 403, 200, 200])
    })

    it('une version périmée est refusée comme pour tout autre champ, sans rien écrire', async () => {
      await seed()
      await field('Note', 'text')
      const created = await createIssue(context, world, world.member)
      await patch(created.body.number, { version: 1, custom: { note: 'A' } })

      const stale = await patch(created.body.number, { version: 1, custom: { note: 'B' } })

      expect(stale.status).toBe(409)
      expect(stale.body).toMatchObject({ reason: 'stale' })
      expect(await stored(created.body.number)).toEqual({ note: 'A' })
    })

    it('deux écritures simultanées sur la même version : une seule passe', async () => {
      await seed()
      await field('Note', 'text')
      const created = await createIssue(context, world, world.member)

      const results = await Promise.all(
        ['A', 'B', 'C'].map((note) => patch(created.body.number, { version: 1, custom: { note } })),
      )

      expect(results.map((response) => response.status).sort()).toEqual([200, 409, 409])
    })
  })

  describe('changement de type', () => {
    it('garde en base les valeurs des champs qui ne concernent plus le type, sans les servir', async () => {
      await seed()
      await field('Version', 'text', { typeIds: [world.types.Bug] })
      await field('Client', 'text')
      const created = await createIssue(context, world, world.member, {
        typeId: world.types.Bug,
        custom: { version: '1.0', client: 'ACME' },
      })

      const moved = await patch(created.body.number, { version: 1, typeId: world.types.Story })
      const back = await patch(created.body.number, { version: 2, typeId: world.types.Bug })

      expect(moved.status).toBe(200)
      expect(moved.body.custom).toEqual({ client: 'ACME' })
      expect(await stored(created.body.number)).toEqual({ version: '1.0', client: 'ACME' })
      expect(back.body.custom).toEqual({ version: '1.0', client: 'ACME' })
    })

    it('refuse le changement quand un champ obligatoire du nouveau type n a pas de valeur, et le liste', async () => {
      await seed()
      await field('Version', 'text', { typeIds: [world.types.Bug], required: true })
      await field('Gravité', 'text', { typeIds: [world.types.Bug], required: true })
      const created = await createIssue(context, world, world.member)

      const refused = await patch(created.body.number, { version: 1, typeId: world.types.Bug })
      const partial = await patch(created.body.number, {
        version: 1,
        typeId: world.types.Bug,
        custom: { version: '1.0' },
      })
      const accepted = await patch(created.body.number, {
        version: 1,
        typeId: world.types.Bug,
        custom: { version: '1.0', gravite: 'haute' },
      })

      expect(refused.status).toBe(409)
      expect(refused.body).toMatchObject({
        reason: 'required_field_missing',
        fields: ['version', 'gravite'],
      })
      expect(partial.body).toMatchObject({ fields: ['gravite'] })
      expect(accepted.status).toBe(200)
      expect(accepted.body.type.id).toBe(world.types.Bug)
      expect(accepted.body.custom).toEqual({ version: '1.0', gravite: 'haute' })
    })

    it('juge les valeurs reçues contre le nouveau type', async () => {
      await seed()
      await field('Version', 'text', { typeIds: [world.types.Bug] })
      const created = await createIssue(context, world, world.member)

      const early = await patch(created.body.number, { version: 1, custom: { version: '1.0' } })
      const together = await patch(created.body.number, {
        version: 1,
        typeId: world.types.Bug,
        custom: { version: '1.0' },
      })

      expect([early.status, together.status]).toEqual([400, 200])
    })
  })

  describe('filtres de liste', () => {
    const keys = async (query: string): Promise<{ status: number; titles: string[] }> => {
      const response = await send(context, world.member, 'get', `${world.base}/issues?${query}`)

      return {
        status: response.status,
        titles: (response.body.issues ?? []).map((issue: { title: string }) => issue.title).sort(),
      }
    }

    it('filtre par genre : sous-chaîne sans casse, égalité, choix simple et multiple, combinables', async () => {
      await seed()
      const colors = await field('Couleur', 'select', {}, ['Rouge', 'Bleu'])
      const tags = await field('Tags', 'multi_select', {}, ['Un', 'Deux'])
      await field('Note', 'text')
      await field('Budget', 'number')
      await field('Livraison', 'date')
      const make = (title: string, custom: Record<string, unknown>) =>
        createIssue(context, world, world.member, { title, custom })
      await make('un', {
        couleur: colors.options[0]?.id,
        tags: [tags.options[0]?.id],
        note: 'Livraison URGENTE',
        budget: 10,
        livraison: '2027-01-01',
      })
      await make('deux', {
        couleur: colors.options[1]?.id,
        tags: [tags.options[0]?.id, tags.options[1]?.id],
        note: 'calme',
        budget: 20.5,
        livraison: '2027-01-02',
      })
      await make('trois', {})

      const results = {
        text: await keys('cf.note=urgent'),
        number: await keys('cf.budget=20.5'),
        date: await keys('cf.livraison=2027-01-01'),
        select: await keys(`cf.couleur=${colors.options[1]?.id}`),
        multi: await keys(`cf.tags=${tags.options[1]?.id}`),
        multiBoth: await keys(`cf.tags=${tags.options[0]?.id}`),
        combined: await keys(`cf.tags=${tags.options[0]?.id}&cf.budget=10`),
        none: await keys('cf.budget=99'),
        withCore: await keys(`cf.tags=${tags.options[0]?.id}&q=deux`),
      }

      expect(results.text.titles).toEqual(['un'])
      expect(results.number.titles).toEqual(['deux'])
      expect(results.date.titles).toEqual(['un'])
      expect(results.select.titles).toEqual(['deux'])
      expect(results.multi.titles).toEqual(['deux'])
      expect(results.multiBoth.titles).toEqual(['deux', 'un'])
      expect(results.combined.titles).toEqual(['un'])
      expect(results.none.titles).toEqual([])
      expect(results.withCore.titles).toEqual(['deux'])
    })

    it('refuse un champ inconnu ou archivé et une valeur qui ne convient pas', async () => {
      await seed()
      await field('Budget', 'number')
      await field('Livraison', 'date')
      const colors = await field('Couleur', 'select', {}, ['Rouge'])
      const old = await field('Ancien', 'text')
      await manage('post', `/${old.id}/archive`)

      const queries = [
        'cf.inconnu=1',
        'cf.ancien=x',
        'cf.budget=abc',
        'cf.budget=',
        'cf.livraison=demain',
        'cf.couleur=rouge',
        'cf.budget=1&cf.budget=2',
        `cf.couleur=${colors.options[0]?.id}&cf.zzz=1`,
      ]
      for (const query of queries) {
        expect((await keys(query)).status, query).toBe(400)
      }
    })
  })
})
