import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { mentionDoc, textDoc } from '../support/content.js'
import { send } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@richtext.example.test'
const KEYS = ['RTA']

const linkDoc = (href: string): object => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href } }] }],
    },
  ],
})

describe('description riche des tickets', () => {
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
    world = await seedTicketWorld(context, SUFFIX, 'RTA')
  }
  const hostile: [string, object][] = [
    ['un lien javascript:', linkDoc('javascript:alert(1)')],
    ['un nœud inconnu', { type: 'doc', content: [{ type: 'iframe' }] }],
    [
      'un attribut inconnu',
      { type: 'doc', content: [{ type: 'paragraph', attrs: { style: 'x' } }] },
    ],
    ['un objet quelconque', { type: 'doc', extra: { n: 1 } }],
    ["une racine qui n'est pas un document", { type: 'paragraph' }],
  ]

  it('accepte un document valide à la création et le rend tel quel', async () => {
    await seed()

    const created = await createIssue(context, world, world.member, {
      description: mentionDoc(world.viewer.id, 'Viewer'),
    })

    expect(created.status).toBe(201)
    expect(created.body.description).toEqual(mentionDoc(world.viewer.id, 'Viewer'))
  })

  it.each(hostile)('refuse à la création %s', async (_name, description) => {
    await seed()

    const created = await createIssue(context, world, world.member, { description })

    expect(created.status).toBe(400)
  })

  it.each(hostile)(
    'refuse à la modification %s, et le ticket reste inchangé',
    async (_name, description) => {
      await seed()
      await createIssue(context, world, world.member, { description: textDoc('avant') })

      const patched = await send(context, world.member, 'patch', `${world.base}/issues/1`, {
        version: 1,
        description,
      })

      expect(patched.status).toBe(400)
      const issue = await send(context, world.member, 'get', `${world.base}/issues/1`)
      expect(issue.body).toMatchObject({ version: 1, description: textDoc('avant') })
    },
  )

  it('accepte null, à la création comme à la modification', async () => {
    await seed()
    const created = await createIssue(context, world, world.member, { description: null })
    await send(context, world.member, 'patch', `${world.base}/issues/1`, {
      version: 1,
      description: textDoc('a'),
    })

    const cleared = await send(context, world.member, 'patch', `${world.base}/issues/1`, {
      version: 2,
      description: null,
    })

    expect(created.status).toBe(201)
    expect(cleared.body.description).toBeNull()
  })

  it('refuse un document trop imbriqué ou trop gros', async () => {
    await seed()
    let deep: object = { type: 'paragraph' }
    for (let level = 0; level < 13; level += 1) {
      deep = { type: 'blockquote', content: [deep] }
    }

    const nested = await createIssue(context, world, world.member, {
      description: { type: 'doc', content: [deep] },
    })
    const large = await createIssue(context, world, world.member, {
      description: textDoc('x'.repeat(61_000)),
    })

    expect([nested.status, large.status]).toEqual([400, 400])
  })

  it('un ticket dont la description ne respecte pas le schéma se lit tel que stocké', async () => {
    await seed()
    await createIssue(context, world, world.member)
    const legacy = { type: 'doc', content: [{ a: 1 }], extra: true }
    await context.prisma.issue.updateMany({ data: { description: legacy } })

    const read = await send(context, world.viewer, 'get', `${world.base}/issues/1`)
    const list = await send(context, world.viewer, 'get', `${world.base}/issues`)

    expect(read.body.description).toEqual(legacy)
    expect(list.body.issues[0].description).toEqual(legacy)
  })
})
