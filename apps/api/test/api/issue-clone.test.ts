import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { clearStoredFiles, pngBytes, storedFiles, textDoc, upload } from '../support/content.js'
import { send } from '../support/people.js'
import { enableSprints, history, sprint, ticket } from '../support/planning.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@clone.example.test'
const KEYS = ['CLO']

describe('copie d un ticket', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
    await clearStoredFiles()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
    await clearStoredFiles()
  })

  const issuePath = (number: number, suffix = ''): string =>
    `${world.base}/issues/${number}${suffix}`
  const clone = (number: number, body: object, who = world.lead) =>
    send(context, who, 'post', issuePath(number, '/clone'), body)

  /** Un ticket riche : description, étiquettes, points, responsable, sprint, version, un lien, une pièce jointe. */
  const seedRich = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'CLO')
    await enableSprints(context, world)
    const planned = await sprint(context, world, 'Sprint A')
    const version = (
      await send(context, world.lead, 'post', `${world.base}/versions`, { name: 'v1' })
    ).body
    await ticket(context, world, {
      title: 'Original',
      description: textDoc('Le corps'),
      priority: 'high',
      labels: ['front', 'api'],
      points: 3,
      assigneeId: world.member.id,
      sprintId: planned.id,
      fixVersionId: version.id,
    })
    await ticket(context, world, { title: 'Voisin' })
    await send(context, world.lead, 'post', issuePath(1, '/links'), {
      type: 'relates',
      targetKey: 'CLO-2',
    })
    await upload(context, world.lead, issuePath(1, '/attachments'), {
      content: pngBytes('pixels'),
      filename: 'photo.png',
    })
    await send(context, world.member, 'post', issuePath(1, '/comments'), {
      body: textDoc('Un mot'),
    })
    await send(context, world.otherMember, 'post', issuePath(1, '/watchers'), {})
  }

  it('crée la copie par la création ordinaire : statut initial, auteur de la demande, lien « clone de », jamais les commentaires', async () => {
    await seedRich()

    const response = await clone(1, { title: 'Copie de Original' }, world.member)

    expect(response.status).toBe(201)
    expect(response.body.issue).toMatchObject({
      key: 'CLO-3',
      title: 'Copie de Original',
      priority: 'high',
      status: { name: 'À faire' },
      reporter: { id: world.member.id },
      description: textDoc('Le corps'),
      labels: [],
      points: null,
      assignee: null,
      sprint: null,
      commentCount: 0,
      attachmentCount: 0,
    })
    const links = (await send(context, world.lead, 'get', issuePath(3, '/links'))).body.links
    expect(links).toEqual([
      expect.objectContaining({
        type: 'clones',
        relation: 'clones',
        issue: expect.objectContaining({ key: 'CLO-1' }),
      }),
    ])
    const original = (await send(context, world.lead, 'get', issuePath(1, '/links'))).body.links
    expect(original.map((entry: { relation: string }) => entry.relation).sort()).toEqual([
      'cloned_by',
      'relates',
    ])
    expect((await history(context, world, 3)).map((row) => row.field)).toEqual(
      expect.arrayContaining(['created', 'link']),
    )
    expect(
      (await send(context, world.lead, 'get', issuePath(3, '/comments'))).body.comments,
    ).toEqual([])
  })

  it('reprend ce qu on choisit : étiquettes, responsable, sprint, version, points, liens, observateurs', async () => {
    await seedRich()

    const response = await clone(1, {
      title: 'Copie complète',
      copy: {
        labels: true,
        assignee: true,
        sprint: true,
        version: true,
        points: true,
        links: true,
        watchers: true,
      },
    })

    expect(response.status).toBe(201)
    expect(response.body.issue).toMatchObject({
      labels: ['api', 'front'],
      points: 3,
      assignee: { id: world.member.id },
      sprint: { name: 'Sprint A' },
      fixVersion: { name: 'v1' },
    })
    expect(response.body.copied).toMatchObject({ links: 1, watchers: expect.any(Number) })
    const links = (await send(context, world.lead, 'get', issuePath(3, '/links'))).body.links
    expect(links.map((entry: { relation: string }) => entry.relation).sort()).toEqual([
      'clones',
      'relates',
    ])
    const watchers = (await send(context, world.lead, 'get', issuePath(3, '/watchers'))).body
      .watchers as { id: string }[]
    expect(watchers.map((entry) => entry.id)).toEqual(
      expect.arrayContaining([world.lead.id, world.member.id, world.otherMember.id]),
    )
  })

  it('recopie les pièces jointes dans le stockage sous une clé neuve, sans partager le fichier', async () => {
    await seedRich()
    expect(await storedFiles()).toHaveLength(1)

    const response = await clone(1, { title: 'Avec fichier', copy: { attachments: true } })

    expect(response.body.copied.attachments).toBe(1)
    expect(await storedFiles()).toHaveLength(2)
    const rows = await context.prisma.issueAttachment.findMany({ orderBy: { createdAt: 'asc' } })
    expect(rows).toHaveLength(2)
    expect(rows[0]?.storageKey).not.toBe(rows[1]?.storageKey)
    expect(rows[0]?.sha256).toBe(rows[1]?.sha256)
    const content = await send(
      context,
      world.lead,
      'get',
      issuePath(3, `/attachments/${rows[1]?.id}/content`),
    )
    expect(content.status).toBe(200)
  })

  it('copie les sous-tâches comme sous-tâches de la copie, et dit ce qui est ignoré', async () => {
    await seedRich()
    for (const title of ['Un', 'Deux']) {
      await createIssue(context, world, world.lead, {
        typeId: world.types['Sous-tâche'],
        parentId: (await send(context, world.lead, 'get', issuePath(1))).body.id,
        title,
        points: 1,
      })
    }

    const response = await clone(1, { title: 'Copie', copy: { subtasks: true } })

    expect(response.body.copied.subtasks).toBe(2)
    expect(response.body.issue.subtaskCount).toBe(2)
    const children = (
      await send(
        context,
        world.lead,
        'get',
        `${world.base}/issues?parent=${response.body.issue.id}&order=asc`,
      )
    ).body.issues
    expect(children.map((child: { title: string }) => child.title)).toEqual(['Un', 'Deux'])
    expect(children[0]).toMatchObject({ points: null, type: { isSubtask: true } })
  })

  it('une sous-tâche copiée reste une sous-tâche du même parent', async () => {
    await seedRich()
    const parent = (await send(context, world.lead, 'get', issuePath(1))).body
    await createIssue(context, world, world.lead, {
      typeId: world.types['Sous-tâche'],
      parentId: parent.id,
      title: 'Sous',
    })

    const response = await clone(3, { title: 'Copie de Sous' })

    expect(response.status).toBe(201)
    expect(response.body.issue).toMatchObject({
      type: { isSubtask: true },
      parent: { key: 'CLO-1' },
    })
  })

  it('exige issue.create et la lecture : un lecteur a 403, un inconnu 404, un corps invalide 400', async () => {
    await seedRich()

    const viewer = await clone(1, { title: 'x' }, world.viewer)
    const outsider = await clone(1, { title: 'x' }, world.outsider)
    const empty = await clone(1, { title: '  ' })
    const unknown = await clone(99, { title: 'x' })
    const strange = await clone(1, { title: 'x', copy: { comments: true } })

    expect([viewer.status, outsider.status, empty.status, unknown.status, strange.status]).toEqual([
      403, 404, 400, 404, 400,
    ])
  })

  it('applique les champs obligatoires et les droits de la création : un membre ne désigne pas un autre responsable', async () => {
    await seedRich()
    await send(context, world.admin, 'post', `${world.base}/fields`, {
      name: 'Équipe',
      kind: 'text',
      required: true,
    })

    const memberAssigns = await clone(
      1,
      { title: 'x', copy: { assignee: true } },
      world.otherMember,
    )
    const required = await clone(1, { title: 'x' })

    expect(memberAssigns.status).toBe(403)
    expect(required.status).toBe(400)
  })
})
