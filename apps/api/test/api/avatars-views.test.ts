import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call } from '../support/admin.js'
import { png } from '../support/avatar-images.js'
import { mentionDoc, textDoc } from '../support/content.js'
import { joinSpace, newPage, newSpace, purgeSpaces } from '../support/documents.js'
import { person, purgePeople, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { createIssue, seedTicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@avatars-views.example.test'
const SPACE = 'AVV'
const PROJECT = 'AVW'

describe('la référence de compte : pages, versions, commentaires de page, notifications et accueil', () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeSpaces(context, [SPACE])
    await purgePeople(context, SUFFIX, [PROJECT])
    await flushTestValkey(context.valkey.client)
  })

  const withPicture = async (who: Person): Promise<void> => {
    const response = await call(context, 'put', '/api/account/avatar/image', who.cookie)
      .set('Content-Type', 'application/octet-stream')
      .send(png(64, 64))
    expect(response.status).toBe(204)
  }

  const image = { kind: 'image', version: 1 }

  it("porte l'avatar de l'auteur de la page, de son dernier éditeur, de ses commentaires et des mentions", async () => {
    const owner = await person(context, `owner${SUFFIX}`)
    const member = await person(context, `member${SUFFIX}`)
    await withPicture(owner)
    await call(context, 'put', '/api/account/avatar', member.cookie).send({ preset: 'kite' })
    const space = await newSpace(context, SPACE, owner)
    await joinSpace(context, member, 'space-member', space.id)
    const pageId = await newPage(context, space.id, 'Page illustrée', null, owner)

    const page = await send(context, member, 'get', `/api/pages/${pageId}`)
    const comment = await send(context, owner, 'post', `/api/pages/${pageId}/comments`, {
      body: mentionDoc(member.id, 'Member'),
    })
    const listed = await send(context, member, 'get', `/api/pages/${pageId}/comments`)
    const mentions = await send(context, member, 'get', '/api/page-notifications')
    const tree = await send(context, member, 'get', `/api/spaces/${space.id}/pages`)

    expect(page.body.author.avatar).toEqual(image)
    expect(comment.body.author.avatar).toEqual(image)
    expect(listed.body.comments[0].author.avatar).toEqual(image)
    expect(mentions.body.notifications[0].actor.avatar).toEqual(image)
    expect(JSON.stringify(tree.body)).not.toContain('"avatarKind"')
  })

  it("porte l'avatar de l'auteur d'une notification de ticket et du dernier changement d'un ticket suivi", async () => {
    const world = await seedTicketWorld(context, SUFFIX, PROJECT)
    await call(context, 'put', '/api/account/avatar', world.lead.cookie).send({ preset: 'peak' })
    await createIssue(context, world, world.member)
    await send(context, world.member, 'post', `${world.base}/issues/1/watchers`, {})

    await send(context, world.lead, 'post', `${world.base}/issues/1/comments`, {
      body: mentionDoc(world.member.id, 'Member'),
    })
    await send(context, world.lead, 'patch', `${world.base}/issues/1`, {
      title: 'Titre changé',
      version: 1,
    })
    const notifications = await send(context, world.member, 'get', '/api/notifications')
    const home = await send(context, world.member, 'get', '/api/home')

    expect(notifications.body.notifications[0].actor.avatar).toEqual({
      kind: 'preset',
      preset: 'peak',
    })
    expect(home.body.watched.issues[0].changedBy.avatar).toEqual({ kind: 'preset', preset: 'peak' })
  })

  it("porte l'avatar du responsable sur le tableau, le backlog, la liste des tickets et les epics", async () => {
    const world = await seedTicketWorld(context, SUFFIX, PROJECT)
    await call(context, 'put', '/api/account/avatar', world.member.cookie).send({ preset: 'kite' })
    const epic = await createIssue(context, world, world.lead, {
      title: 'Epic',
      typeId: world.types.Epic,
      assigneeId: world.member.id,
    })
    await createIssue(context, world, world.lead, { assigneeId: world.member.id })
    const preset = { kind: 'preset', preset: 'kite' }

    const board = await send(context, world.member, 'get', `${world.base}/board`)
    const backlog = await send(context, world.member, 'get', `${world.base}/backlog`)
    const list = await send(context, world.member, 'get', `${world.base}/issues`)
    const epics = await send(context, world.member, 'get', `${world.base}/epics`)

    expect(epic.status).toBe(201)
    expect(board.body.columns[0].issues[0].assignee.avatar).toEqual(preset)
    expect(backlog.body.groups[0].issues[0].assignee.avatar).toEqual(preset)
    expect(list.body.issues[0].assignee.avatar).toEqual(preset)
    expect(epics.body.epics[0].assignee.avatar).toEqual(preset)
  })

  it("ne donne aucune adresse d'image ni aucun avatar à l'API publique et aux événements", async () => {
    const world = await seedTicketWorld(context, SUFFIX, PROJECT)
    await withPicture(world.member)
    await createIssue(context, world, world.member)
    await send(context, world.member, 'post', `${world.base}/issues/1/comments`, {
      body: textDoc('Salut'),
    })

    const { toActor } = await import('../../src/api-v1/core/dto.js')
    const actor = toActor({
      id: world.member.id,
      displayName: 'Camille',
      kind: 'person',
      avatar: { kind: 'image', version: 3 },
    })

    expect(actor).toEqual({ id: world.member.id, displayName: 'Camille', kind: 'person' })
    expect(JSON.stringify(actor)).not.toMatch(/avatar|\/api\/avatars/)
  })
})
