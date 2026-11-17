import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@fields.example.test'
const KEYS = ['CFA', 'CFB']
const UNKNOWN = '00000000-0000-7000-8000-000000000009'

type Field = {
  id: string
  key: string
  name: string
  kind: string
  required: boolean
  position: number
  typeIds: string[]
  archived: boolean
  options: { id: string; label: string; position: number; archived: boolean }[]
}

describe('champs personnalisés : définitions et options', () => {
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
    world = await seedTicketWorld(context, SUFFIX, 'CFA')
  }
  const path = (suffix = ''): string => `${world.base}/fields${suffix}`
  const list = async (): Promise<Field[]> =>
    (await send(context, world.admin, 'get', path())).body.fields
  const create = (body: Record<string, unknown>) =>
    send(context, world.admin, 'post', path(), { kind: 'text', ...body })
  const audit = (action: string): Promise<number> =>
    context.prisma.auditEvent.count({
      where: { action, data: { path: ['projectId'], equals: world.projectId } },
    })
  /** Remplit le projet de champs sans passer par l'API, pour atteindre les limites. */
  const fill = async (count: number, archived = false): Promise<void> => {
    await context.prisma.customField.createMany({
      data: Array.from({ length: count }, (_, index) => ({
        projectId: world.projectId,
        key: `filler_${archived ? 'a' : 'x'}${index}`,
        name: `Remplissage ${archived ? 'a' : 'x'}${index}`,
        nameKey: `remplissage ${archived ? 'a' : 'x'}${index}`,
        kind: 'text' as const,
        position: index,
        archived,
      })),
    })
  }

  describe('définitions', () => {
    it('crée un champ à la fin, avec une clé tirée du nom, et la sert avec ses options', async () => {
      await seed()

      const first = await create({ name: '  Date de livraison  ', kind: 'date' })
      const second = await create({ name: 'Priorité client', kind: 'select', required: true })

      expect(first.status).toBe(201)
      expect(first.body).toEqual({
        id: expect.any(String),
        key: 'date_de_livraison',
        name: 'Date de livraison',
        kind: 'date',
        required: false,
        position: 0,
        typeIds: [],
        archived: false,
        options: [],
      })
      expect(second.body).toMatchObject({ key: 'priorite_client', required: true, position: 1 })
      expect((await list()).map((field) => field.key)).toEqual([
        'date_de_livraison',
        'priorite_client',
      ])
      expect(await audit('field.create')).toBe(2)
    })

    it('donne une clé libre quand deux noms donnent la même', async () => {
      await seed()

      await create({ name: 'Budget (k)' })
      const other = await create({ name: 'Budget k' })
      const third = await create({ name: 'Budget-k!' })

      expect([other.body.key, third.body.key]).toEqual(['budget_k_2', 'budget_k_3'])
    })

    it('refuse un nom déjà pris (casse et espaces ignorés), archivé compris, et ne garde qu un champ sous concurrence', async () => {
      await seed()
      const first = await create({ name: 'Client' })
      await send(context, world.admin, 'post', path(`/${first.body.id}/archive`))

      const same = await create({ name: '  client ' })
      const races = await Promise.all(
        Array.from({ length: 5 }, () => create({ name: 'Concurrent' })),
      )

      expect(same.status).toBe(409)
      expect(same.body).toMatchObject({ reason: 'name_taken' })
      expect(races.map((response) => response.status).sort()).toEqual([201, 409, 409, 409, 409])
      expect(
        await context.prisma.customField.count({
          where: { projectId: world.projectId, name: 'Concurrent' },
        }),
      ).toBe(1)
    })

    it('valide le corps : genre inconnu, nom vide ou trop long, champ en trop, type étranger au projet', async () => {
      await seed()

      const bodies = [
        { name: 'A', kind: 'inconnu' },
        { name: '   ', kind: 'text' },
        { name: 'x'.repeat(61), kind: 'text' },
        { name: 'A', kind: 'text', key: 'forcee' },
        { name: 'A', kind: 'text', typeIds: [UNKNOWN] },
        { name: 'A', kind: 'text', required: 'oui' },
      ]
      for (const body of bodies) {
        expect((await send(context, world.admin, 'post', path(), body)).status).toBe(400)
      }
      expect(await list()).toEqual([])
    })

    it('limite à 50 champs actifs : les archivés ne comptent pas, restaurer au maximum est refusé', async () => {
      await seed()
      await fill(50)

      const refused = await create({ name: 'Le cinquante et unième' })
      const [victim] = await list()
      await send(context, world.admin, 'post', path(`/${victim?.id}/archive`))
      const accepted = await create({ name: 'Le cinquante et unième' })
      const restore = await send(context, world.admin, 'post', path(`/${victim?.id}/restore`))

      expect(refused.status).toBe(409)
      expect(refused.body).toMatchObject({ reason: 'limit_reached' })
      expect(accepted.status).toBe(201)
      expect(restore.status).toBe(409)
      expect(restore.body).toMatchObject({ reason: 'limit_reached' })
    })

    it('modifie le nom, le caractère obligatoire, les types concernés et la place ; jamais le genre ni la clé', async () => {
      await seed()
      const a = (await create({ name: 'A' })).body as Field
      await create({ name: 'B' })
      await create({ name: 'C' })

      const edited = await send(context, world.admin, 'patch', path(`/${a.id}`), {
        name: 'Renommé',
        required: true,
        typeIds: [world.types.Bug],
        position: 2,
      })
      const forbidden = await send(context, world.admin, 'patch', path(`/${a.id}`), {
        kind: 'date',
      })
      const keyChange = await send(context, world.admin, 'patch', path(`/${a.id}`), {
        key: 'autre',
      })
      const foreign = await send(context, world.admin, 'patch', path(`/${a.id}`), {
        typeIds: [UNKNOWN],
      })
      const clash = await send(context, world.admin, 'patch', path(`/${a.id}`), { name: ' b ' })

      expect(edited.status).toBe(200)
      expect(edited.body).toMatchObject({
        key: 'a',
        kind: 'text',
        name: 'Renommé',
        required: true,
        typeIds: [world.types.Bug],
        position: 2,
      })
      expect((await list()).map((field) => [field.name, field.position])).toEqual([
        ['B', 0],
        ['C', 1],
        ['Renommé', 2],
      ])
      expect([forbidden.status, keyChange.status, foreign.status]).toEqual([400, 400, 400])
      expect(clash.status).toBe(409)
      expect(await audit('field.update')).toBe(1)
    })

    it('range les champs dans l ordre donné, et refuse un ordre incomplet ou répété', async () => {
      await seed()
      const ids = [
        (await create({ name: 'A' })).body.id,
        (await create({ name: 'B' })).body.id,
        (await create({ name: 'C' })).body.id,
      ]

      const ok = await send(context, world.admin, 'put', path('/order'), {
        ids: [ids[2], ids[0], ids[1]],
      })
      const partial = await send(context, world.admin, 'put', path('/order'), { ids: [ids[0]] })
      const repeated = await send(context, world.admin, 'put', path('/order'), {
        ids: [ids[0], ids[0], ids[1]],
      })

      expect(ok.status).toBe(200)
      expect(ok.body.fields.map((field: Field) => field.name)).toEqual(['C', 'A', 'B'])
      expect([partial.status, repeated.status]).toEqual([400, 400])
      expect((await list()).map((field) => field.name)).toEqual(['C', 'A', 'B'])
    })

    it('archive et restaure : la liste garde les champs archivés, signalés', async () => {
      await seed()
      const field = (await create({ name: 'Client' })).body as Field

      const archived = await send(context, world.admin, 'post', path(`/${field.id}/archive`))
      const listed = await list()
      const restored = await send(context, world.admin, 'post', path(`/${field.id}/restore`))
      const missing = await send(context, world.admin, 'post', path(`/${UNKNOWN}/archive`))

      expect(archived.body).toMatchObject({ archived: true })
      expect(listed.map((row) => [row.key, row.archived])).toEqual([['client', true]])
      expect(restored.body).toMatchObject({ archived: false })
      expect(missing.status).toBe(404)
      expect([await audit('field.archive'), await audit('field.restore')]).toEqual([1, 1])
    })

    it('supprime un champ sans valeur, refuse tant qu un ticket en tient une', async () => {
      await seed()
      const used = (await create({ name: 'Utilisé' })).body as Field
      const free = (await create({ name: 'Libre' })).body as Field
      await createIssue(context, world, world.member, { custom: { utilise: 'valeur' } })

      const refused = await send(context, world.admin, 'delete', path(`/${used.id}`))
      const deleted = await send(context, world.admin, 'delete', path(`/${free.id}`))
      const again = await send(context, world.admin, 'delete', path(`/${free.id}`))

      expect(refused.status).toBe(409)
      expect(refused.body).toMatchObject({ reason: 'field_in_use' })
      expect([deleted.status, again.status]).toEqual([204, 404])
      expect((await list()).map((field) => field.key)).toEqual(['utilise'])
      expect(await audit('field.delete')).toBe(1)
    })

    it('un champ archivé qui garde des valeurs ne se supprime pas non plus', async () => {
      await seed()
      const field = (await create({ name: 'Utilisé' })).body as Field
      await createIssue(context, world, world.member, { custom: { utilise: 'valeur' } })
      await send(context, world.admin, 'post', path(`/${field.id}/archive`))

      const refused = await send(context, world.admin, 'delete', path(`/${field.id}`))

      expect(refused.body).toMatchObject({ reason: 'field_in_use' })
    })

    it('la lecture suit le projet et la gestion demande project.fields.manage', async () => {
      await seed()
      const field = (await create({ name: 'Client' })).body as Field

      const reads = await Promise.all(
        [world.viewer, world.member, world.lead].map((who) => send(context, who, 'get', path())),
      )
      const writes = await Promise.all([
        send(context, world.lead, 'post', path(), { name: 'X', kind: 'text' }),
        send(context, world.member, 'patch', path(`/${field.id}`), { name: 'Y' }),
        send(context, world.viewer, 'delete', path(`/${field.id}`)),
      ])
      const hidden = await send(context, world.outsider, 'get', path())

      expect(reads.map((response) => response.status)).toEqual([200, 200, 200])
      expect(writes.map((response) => response.status)).toEqual([403, 403, 403])
      expect(hidden.status).toBe(404)
      expect(await list()).toHaveLength(1)
    })
  })

  describe('options', () => {
    const addOption = (fieldId: string, label: string) =>
      send(context, world.admin, 'post', path(`/${fieldId}/options`), { label })
    const select = async (kind = 'select'): Promise<Field> =>
      (await create({ name: 'Choix', kind })).body

    it('ajoute à la fin, renomme, range, archive et restaure ; chaque réponse est le champ à jour', async () => {
      await seed()
      const field = await select()

      const one = await addOption(field.id, '  Rouge ')
      const two = await addOption(field.id, 'Bleu')
      const [red, blue] = two.body.options as Field['options']
      const renamed = await send(
        context,
        world.admin,
        'patch',
        path(`/${field.id}/options/${red?.id}`),
        {
          label: 'Écarlate',
        },
      )
      const moved = await send(
        context,
        world.admin,
        'patch',
        path(`/${field.id}/options/${blue?.id}`),
        {
          position: 0,
        },
      )
      const order = await send(context, world.admin, 'put', path(`/${field.id}/options/order`), {
        ids: [red?.id, blue?.id],
      })
      const archived = await send(
        context,
        world.admin,
        'post',
        path(`/${field.id}/options/${red?.id}/archive`),
      )
      const restored = await send(
        context,
        world.admin,
        'post',
        path(`/${field.id}/options/${red?.id}/restore`),
      )

      expect(one.status).toBe(201)
      expect(one.body.options.map((option: { label: string }) => option.label)).toEqual(['Rouge'])
      expect(renamed.body.options[0]).toMatchObject({ id: red?.id, label: 'Écarlate' })
      expect(moved.body.options.map((option: { id: string }) => option.id)).toEqual([
        blue?.id,
        red?.id,
      ])
      expect(order.body.options.map((option: { position: number }) => option.position)).toEqual([
        0, 1,
      ])
      expect(
        archived.body.options.find((option: { id: string }) => option.id === red?.id),
      ).toMatchObject({
        archived: true,
      })
      expect(restored.body.options.every((option: { archived: boolean }) => !option.archived)).toBe(
        true,
      )
      expect(await audit('field.option_add')).toBe(2)
      expect(await audit('field.option_update')).toBe(3)
      expect([await audit('field.option_archive'), await audit('field.option_restore')]).toEqual([
        1, 1,
      ])
    })

    it('refuse un libellé déjà pris dans le champ, mais l accepte dans un autre', async () => {
      await seed()
      const field = await select()
      await addOption(field.id, 'Rouge')

      const clash = await addOption(field.id, ' rouge ')
      const second = (await create({ name: 'Autre', kind: 'multi_select' })).body as Field
      const elsewhere = await addOption(second.id, 'Rouge')

      expect(clash.status).toBe(409)
      expect(clash.body).toMatchObject({ reason: 'name_taken' })
      expect(elsewhere.status).toBe(201)
    })

    it('refuse des options sur un champ qui n en a pas, un libellé invalide, un champ inconnu', async () => {
      await seed()
      const text = (await create({ name: 'Texte' })).body as Field

      const wrongKind = await addOption(text.id, 'Rouge')
      const empty = await addOption((await select()).id, '  ')
      const missing = await addOption(UNKNOWN, 'Rouge')

      expect([wrongKind.status, empty.status, missing.status]).toEqual([400, 400, 404])
    })

    it('limite à 100 options actives : les archivées ne comptent pas, restaurer au maximum est refusé', async () => {
      await seed()
      const field = await select()
      await context.prisma.customFieldOption.createMany({
        data: Array.from({ length: 100 }, (_, index) => ({
          fieldId: field.id,
          label: `Option ${index}`,
          labelKey: `option ${index}`,
          position: index,
        })),
      })
      const [first] = (await list())[0]?.options ?? []

      const refused = await addOption(field.id, 'Une de trop')
      await send(context, world.admin, 'post', path(`/${field.id}/options/${first?.id}/archive`))
      const accepted = await addOption(field.id, 'Une de trop')
      const restore = await send(
        context,
        world.admin,
        'post',
        path(`/${field.id}/options/${first?.id}/restore`),
      )

      expect(refused.status).toBe(409)
      expect(refused.body).toMatchObject({ reason: 'limit_reached' })
      expect(accepted.status).toBe(201)
      expect(restore.status).toBe(409)
    })

    it('supprime une option inutilisée, refuse tant qu un ticket l utilise (choix simple ou multiple)', async () => {
      await seed()
      const single = await select()
      const multi = (await create({ name: 'Plusieurs', kind: 'multi_select' })).body as Field
      const optionsOf = async (field: Field): Promise<string[]> => {
        await addOption(field.id, 'Un')
        await addOption(field.id, 'Deux')

        return (await list()).find((row) => row.id === field.id)?.options.map((o) => o.id) ?? []
      }
      const [s1, s2] = await optionsOf(single)
      const [m1, m2] = await optionsOf(multi)
      await createIssue(context, world, world.member, {
        custom: { choix: s1, plusieurs: [m1, m2] },
      })
      const del = (field: Field, id?: string) =>
        send(context, world.admin, 'delete', path(`/${field.id}/options/${id}`))

      const usedSingle = await del(single, s1)
      const usedMulti = await del(multi, m2)
      const freeSingle = await del(single, s2)
      const missing = await del(single, s2)

      expect([usedSingle.status, usedMulti.status]).toEqual([409, 409])
      expect(usedSingle.body).toMatchObject({ reason: 'option_in_use' })
      expect([freeSingle.status, missing.status]).toEqual([204, 404])
      expect(await audit('field.option_delete')).toBe(1)
    })
  })
})
