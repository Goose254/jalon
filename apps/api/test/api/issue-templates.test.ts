import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { textDoc } from '../support/content.js'
import { send } from '../support/people.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@templates.example.test'
const KEYS = ['TPA', 'TPB']
const UNKNOWN = '00000000-0000-7000-8000-000000000009'

type Template = {
  id: string
  name: string
  typeId: string
  isDefault: boolean
  position: number
}

const linkDoc = (href: string): object => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href } }] }],
    },
  ],
})

describe('modèles de ticket', () => {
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
    world = await seedTicketWorld(context, SUFFIX, 'TPA')
  }
  const path = (suffix = ''): string => `${world.base}/issue-templates${suffix}`
  const create = (body: Record<string, unknown>) =>
    send(context, world.admin, 'post', path(), { typeId: world.types['Bug'], ...body })
  const list = async (): Promise<Template[]> =>
    (await send(context, world.admin, 'get', path())).body.templates
  const defaults = async (): Promise<string[]> =>
    (await list()).filter((template) => template.isDefault).map((template) => template.name)
  const audit = (action: string): Promise<number> =>
    context.prisma.auditEvent.count({
      where: { action, data: { path: ['projectId'], equals: world.projectId } },
    })

  it('crée, lit, modifie, ordonne et supprime un modèle, avec un événement d audit par écriture', async () => {
    await seed()

    const created = await create({
      name: '  Anomalie  ',
      summary: 'Pour signaler un défaut',
      titlePrefix: '[Bug] ',
      description: textDoc('Étapes pour reproduire'),
      priority: 'high',
      labels: ['qa', 'QA', 'front'],
    })
    const second = await create({ name: 'Demande', typeId: world.types['Story'] })

    expect(created.status).toBe(201)
    expect(created.body).toEqual({
      id: expect.any(String),
      name: 'Anomalie',
      summary: 'Pour signaler un défaut',
      typeId: world.types['Bug'],
      titlePrefix: '[Bug] ',
      description: textDoc('Étapes pour reproduire'),
      priority: 'high',
      labels: ['qa', 'front'],
      isDefault: false,
      position: 0,
    })
    expect(second.body).toMatchObject({ titlePrefix: '', description: null, priority: null })
    expect((await send(context, world.member, 'get', path(`/${created.body.id}`))).body).toEqual(
      created.body,
    )

    const patched = await send(context, world.admin, 'patch', path(`/${created.body.id}`), {
      name: 'Anomalie bloquante',
      priority: null,
      description: null,
      position: 1,
    })
    expect(patched.status).toBe(200)
    expect(patched.body).toMatchObject({ name: 'Anomalie bloquante', priority: null, position: 1 })
    expect((await list()).map((template) => template.name)).toEqual([
      'Demande',
      'Anomalie bloquante',
    ])

    const ordered = await send(context, world.admin, 'put', path('/order'), {
      ids: [created.body.id, second.body.id],
    })
    expect(ordered.body.templates.map((template: Template) => template.name)).toEqual([
      'Anomalie bloquante',
      'Demande',
    ])
    expect(
      (await send(context, world.admin, 'put', path('/order'), { ids: [UNKNOWN] })).status,
    ).toBe(400)

    expect((await send(context, world.admin, 'delete', path(`/${created.body.id}`))).status).toBe(
      204,
    )
    expect((await send(context, world.admin, 'delete', path(`/${created.body.id}`))).status).toBe(
      404,
    )
    expect(await list()).toEqual([expect.objectContaining({ name: 'Demande', position: 0 })])
    expect(await audit('template.create')).toBe(2)
    expect(await audit('template.update')).toBe(2)
    expect(await audit('template.delete')).toBe(1)
  })

  it('refuse un nom déjà pris à la casse près, à la création comme au renommage', async () => {
    await seed()
    await create({ name: 'Anomalie' })
    const other = await create({ name: 'Demande' })

    const taken = await create({ name: 'ANOMALIE' })
    const renamed = await send(context, world.admin, 'patch', path(`/${other.body.id}`), {
      name: 'anomalie',
    })

    expect(taken.status).toBe(409)
    expect(taken.body.reason).toBe('name_taken')
    expect(renamed.body.reason).toBe('name_taken')
  })

  it('garde au plus un modèle par défaut par type, y compris quand un modèle change de type', async () => {
    await seed()
    const first = await create({ name: 'Un', isDefault: true })
    await create({ name: 'Deux', isDefault: true })
    const story = await create({ name: 'Trois', typeId: world.types['Story'], isDefault: true })

    expect(await defaults()).toEqual(['Deux', 'Trois'])

    const set = await send(context, world.admin, 'put', path(`/${first.body.id}/default`), {
      isDefault: true,
    })
    expect(set.body.isDefault).toBe(true)
    expect(await defaults()).toEqual(['Un', 'Trois'])

    await send(context, world.admin, 'patch', path(`/${story.body.id}`), {
      typeId: world.types['Bug'],
    })
    expect(await defaults()).toEqual(['Trois'])

    await send(context, world.admin, 'put', path(`/${story.body.id}/default`), { isDefault: false })
    expect(await defaults()).toEqual([])
    expect(await audit('template.default_set')).toBe(1)
    expect(await audit('template.default_unset')).toBe(1)
  })

  it('laisse un seul défaut quand plusieurs modèles le demandent en même temps', async () => {
    await seed()
    const ids: string[] = []
    for (const name of ['A', 'B', 'C', 'D', 'E']) {
      ids.push((await create({ name })).body.id as string)
    }

    const answers = await Promise.all(
      ids.map((id) =>
        send(context, world.admin, 'put', path(`/${id}/default`), { isDefault: true }),
      ),
    )

    expect(answers.map((answer) => answer.status)).toEqual([200, 200, 200, 200, 200])
    expect(await defaults()).toHaveLength(1)
  })

  it('tient les limites : nombre de modèles, longueurs, étiquettes', async () => {
    await seed()
    await context.prisma.issueTemplate.createMany({
      data: Array.from({ length: 49 }, (_, index) => ({
        projectId: world.projectId,
        typeId: world.types['Tâche'],
        name: `Remplissage ${index}`,
        nameKey: `remplissage ${index}`,
        position: index,
      })),
    })

    expect((await create({ name: 'x'.repeat(81) })).status).toBe(400)
    expect((await create({ name: 'Long', titlePrefix: 'x'.repeat(61) })).status).toBe(400)
    expect((await create({ name: 'Long', summary: 'x'.repeat(201) })).status).toBe(400)
    expect(
      (await create({ name: 'Étiquettes', labels: Array.from({ length: 21 }, (_, i) => `l${i}`) }))
        .status,
    ).toBe(400)
    expect((await create({ name: 'Cinquantième' })).status).toBe(201)
    const over = await create({ name: 'De trop' })
    expect(over.status).toBe(409)
    expect(over.body.reason).toBe('template_limit')
  })

  it.each([
    ['un lien javascript:', linkDoc('javascript:alert(1)')],
    ['un nœud inconnu', { type: 'doc', content: [{ type: 'iframe' }] }],
    [
      'un attribut inconnu',
      { type: 'doc', content: [{ type: 'paragraph', attrs: { style: 'x' } }] },
    ],
  ])('refuse une description avec %s, comme pour un ticket', async (_name, description) => {
    await seed()
    const created = await create({ name: 'Sain' })

    expect((await create({ name: 'Hostile', description })).status).toBe(400)
    expect(
      (await send(context, world.admin, 'patch', path(`/${created.body.id}`), { description }))
        .status,
    ).toBe(400)
    expect(await list()).toHaveLength(1)
  })

  it('ouvre la lecture à qui crée des tickets et réserve la gestion à l administrateur', async () => {
    await seed()
    const created = await create({ name: 'Anomalie' })
    const item = path(`/${created.body.id}`)

    expect((await send(context, world.member, 'get', path())).status).toBe(200)
    expect((await send(context, world.lead, 'get', item)).status).toBe(200)
    expect((await send(context, world.member, 'post', path(), { name: 'X' })).status).toBe(403)
    expect((await send(context, world.lead, 'patch', item, { name: 'Y' })).status).toBe(403)
    expect((await send(context, world.member, 'delete', item)).status).toBe(403)
    expect((await send(context, world.viewer, 'get', path())).status).toBe(403)
    expect((await send(context, world.outsider, 'get', path())).status).toBe(404)
    expect((await send(context, world.outsider, 'get', item)).status).toBe(404)
  })

  it('cache un projet à l administrateur d un autre projet et refuse un type venu d ailleurs', async () => {
    await seed()
    const created = await create({ name: 'Anomalie' })
    const other = await seedTicketWorld(context, `+b${SUFFIX}`, 'TPB')

    expect((await send(context, other.admin, 'get', path())).status).toBe(404)
    expect((await send(context, other.admin, 'delete', path(`/${created.body.id}`))).status).toBe(
      404,
    )
    expect(
      (await send(context, other.admin, 'get', `${other.base}/issue-templates/${created.body.id}`))
        .status,
    ).toBe(404)
    expect((await create({ name: 'Étranger', typeId: other.types['Bug'] })).status).toBe(400)
    expect(
      (
        await send(context, world.admin, 'patch', path(`/${created.body.id}`), {
          typeId: other.types['Bug'],
        })
      ).status,
    ).toBe(400)
  })

  it('disparaît avec son type', async () => {
    await seed()
    const type = await send(context, world.admin, 'post', `${world.base}/workflow/types`, {
      name: 'Incident',
    })
    await create({ name: 'Incident', typeId: type.body.id, isDefault: true })

    const removed = await send(
      context,
      world.admin,
      'delete',
      `${world.base}/workflow/types/${type.body.id}`,
    )

    expect(removed.status).toBe(204)
    expect(await list()).toEqual([])
  })
})
