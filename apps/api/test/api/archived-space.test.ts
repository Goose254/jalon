import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { clearStoredFiles, pngBytes, textDoc, upload } from '../support/content.js'
import { joinSpace, newPage, newSpace, purgeSpaces, user } from '../support/documents.js'
import { person, purgePeople, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { seedTicketWorld, purgeTickets } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@archived-space.example.test'
const KEY = 'ARS'
const PROJECT_KEY = 'ARK'

describe('un espace archivé est en lecture seule', () => {
  let context: AccountsContext
  let owner: Person
  let member: Person
  let viewer: Person
  let spaceId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    owner = await person(context, `owner${SUFFIX}`)
    member = await person(context, `member${SUFFIX}`)
    viewer = await person(context, `viewer${SUFFIX}`)
    spaceId = (await newSpace(context, KEY, owner)).id
    await joinSpace(context, member, 'space-member', spaceId)
    await joinSpace(context, viewer, 'space-viewer', spaceId)
  })

  afterAll(async () => {
    await clearStoredFiles()
    await purgeSpaces(context, [KEY])
    await purgeTickets(context, SUFFIX, [PROJECT_KEY])
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('chaque écriture sur ses pages, commentaires, pièces jointes, restrictions et membres répond 409 `space_archived` ; les lectures marchent ; la restauration lève tout', async () => {
    const page = await newPage(context, spaceId, 'Page vivante', null, owner)
    const child = await newPage(context, spaceId, 'Enfant', page, owner)
    const gone = await newPage(context, spaceId, 'Déjà archivée', null, owner)
    const attached = await upload(context, owner, `/api/pages/${page}/attachments`, {
      content: pngBytes(),
      filename: 'a.png',
    })
    const comment = await send(context, member, 'post', `/api/pages/${page}/comments`, {
      body: textDoc('avant'),
    })
    await send(context, owner, 'post', `/api/pages/${gone}/archive`, {})
    const binding = await context.prisma.roleBinding.findFirstOrThrow({
      where: { principalId: viewer.id, scopeId: spaceId },
    })
    await send(context, owner, 'post', `/api/spaces/${spaceId}/archive`)

    const writes: [string, Promise<{ status: number; body: { reason?: string } }>][] = [
      ['rename', send(context, member, 'patch', `/api/pages/${page}`, { title: 'Autre' })],
      ['create', send(context, member, 'post', `/api/spaces/${spaceId}/pages`, { title: 'Neuve' })],
      ['move', send(context, member, 'post', `/api/pages/${child}/move`, { parentId: null })],
      ['archive', send(context, owner, 'post', `/api/pages/${child}/archive`, {})],
      ['restore', send(context, owner, 'post', `/api/pages/${gone}/restore`)],
      [
        'content',
        send(context, member, 'put', `/api/pages/${page}/content`, { content: textDoc('x') }),
      ],
      [
        'restrict',
        send(context, owner, 'put', `/api/pages/${page}/restrictions/view`, {
          principals: [user(owner)],
        }),
      ],
      ['unrestrict', send(context, owner, 'delete', `/api/pages/${page}/restrictions/view`)],
      [
        'comment',
        send(context, member, 'post', `/api/pages/${page}/comments`, { body: textDoc('x') }),
      ],
      [
        'edit comment',
        send(context, member, 'patch', `/api/pages/${page}/comments/${comment.body.id}`, {
          body: textDoc('y'),
        }),
      ],
      [
        'upload',
        upload(context, member, `/api/pages/${page}/attachments`, {
          content: pngBytes(),
          filename: 'b.png',
        }),
      ],
      [
        'delete attachment',
        send(context, owner, 'delete', `/api/pages/${page}/attachments/${attached.body.id}`),
      ],
      [
        'add member',
        send(context, owner, 'post', `/api/spaces/${spaceId}/members`, {
          principalType: 'user',
          principalId: viewer.id,
          role: 'space-member',
        }),
      ],
      [
        'change member',
        send(context, owner, 'patch', `/api/spaces/${spaceId}/members/${binding.id}`, {
          role: 'space-member',
        }),
      ],
      [
        'remove member',
        send(context, owner, 'delete', `/api/spaces/${spaceId}/members/${binding.id}`),
      ],
    ]
    try {
      for (const [label, response] of writes) {
        const { status, body } = await response
        expect([status, body.reason], label).toEqual([409, 'space_archived'])
      }
      for (const path of [
        `/api/pages/${page}`,
        `/api/spaces/${spaceId}/pages`,
        `/api/pages/${page}/comments`,
        `/api/pages/${page}/attachments`,
        `/api/pages/${page}/attachments/${attached.body.id}/content`,
        `/api/pages/${page}/restrictions`,
        `/api/pages/${page}/versions`,
        `/api/pages/${page}/export.md`,
        `/api/spaces/${spaceId}/members`,
      ]) {
        expect((await send(context, viewer, 'get', path)).status, path).toBe(200)
      }
      expect(
        (await send(context, viewer, 'get', `/api/search?q=vivante&kind=page`)).body.results,
      ).toHaveLength(1)
    } finally {
      await send(context, owner, 'post', `/api/spaces/${spaceId}/restore`)
    }

    const lifted = await send(context, member, 'patch', `/api/pages/${page}`, { title: 'Autre' })
    expect(lifted.status).toBe(200)
  })

  it("la base de connaissances d'un projet archivé est en lecture seule, et redevient modifiable avec le projet", async () => {
    const world: TicketWorld = await seedTicketWorld(context, `.k${SUFFIX}`, PROJECT_KEY)
    const kb = (
      await context.prisma.space.findUniqueOrThrow({ where: { projectId: world.projectId } })
    ).id
    const page = await newPage(context, kb, 'Page du projet', null, world.admin)
    await send(context, world.admin, 'post', `/api/projects/${world.projectId}/archive`)
    try {
      const rename = await send(context, world.member, 'patch', `/api/pages/${page}`, {
        title: 'Autre',
      })
      const comment = await send(context, world.member, 'post', `/api/pages/${page}/comments`, {
        body: textDoc('x'),
      })
      const read = await send(context, world.viewer, 'get', `/api/pages/${page}`)

      expect([rename.status, comment.status, read.status]).toEqual([409, 409, 200])
      expect(rename.body).toMatchObject({ reason: 'space_archived' })
    } finally {
      await send(context, world.admin, 'post', `/api/projects/${world.projectId}/restore`)
    }
    expect(
      (await send(context, world.member, 'patch', `/api/pages/${page}`, { title: 'Autre' })).status,
    ).toBe(200)
  })
})
