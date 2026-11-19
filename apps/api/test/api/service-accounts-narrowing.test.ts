import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { newPage, newSpace, purgeSpaces } from '../support/documents.js'
import { purgePeople, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
  v1,
} from '../support/service-accounts.js'
import { createIssue, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@sanarrow.example.test'

describe("un jeton limité aux seuls projets ou aux seuls espaces n'atteint rien d'autre", () => {
  let context: AccountsContext
  let world: TicketWorld
  let admin: Person
  let space: { id: string; key: string }
  let knowledgeBaseId: string
  let ticketKey: string
  let spacesOnly: string
  let projectsOnly: string
  let unrestricted: string

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedTicketWorld(context, SUFFIX, 'SANARR')
    admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const accountId = await seedServiceAccount(context, admin.id, 'narrow')
    await grantToServiceAccount(context, accountId, 'project-lead', { projectId: world.projectId })
    space = await newSpace(context, 'SANARS', world.admin)
    await grantToServiceAccount(context, accountId, 'space-admin', { spaceId: space.id })
    await newPage(context, space.id, 'Page narrowvisible', null, world.admin)
    ticketKey = (await createIssue(context, world, world.admin, { title: 'Narrowhidden' })).body.key
    knowledgeBaseId = (
      await context.prisma.space.findFirstOrThrow({ where: { projectId: world.projectId } })
    ).id
    await newPage(context, knowledgeBaseId, 'Page narrowhiddenkb', null, world.admin)
    spacesOnly = (await issueToken(context, admin.id, accountId, { spaces: [space.id] })).token
    projectsOnly = (await issueToken(context, admin.id, accountId, { projects: [world.projectId] }))
      .token
    unrestricted = (await issueToken(context, admin.id, accountId)).token
  })

  afterAll(async () => {
    await purgeServiceAccounts(context)
    await purgeSpaces(context, ['SANARS'])
    await purgePeople(context, SUFFIX, ['SANARR'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  const status = async (path: string, token: string): Promise<number> =>
    (await v1(context, 'get', path, token)).status

  it("un jeton limité aux espaces n'atteint ni le projet, ni ses tickets, ni sa base de connaissances", async () => {
    expect(await status(`/spaces/${space.id}`, spacesOnly)).toBe(200)
    expect(await status('/projects/SANARR', spacesOnly)).toBe(404)
    expect(await status(`/tickets/${ticketKey}`, spacesOnly)).toBe(404)
    expect(await status(`/spaces/${knowledgeBaseId}`, spacesOnly)).toBe(404)
    expect(await status(`/spaces/${knowledgeBaseId}/pages`, spacesOnly)).toBe(404)
    const found = await v1(context, 'get', '/search?q=narrowhidden', spacesOnly)
    const listed = await v1(context, 'get', '/projects', spacesOnly)
    expect(found.body.items).toEqual([])
    expect(listed.body.items).toEqual([])
  })

  it("un jeton limité aux projets n'atteint aucun espace autonome", async () => {
    expect(await status('/projects/SANARR', projectsOnly)).toBe(200)
    expect(await status(`/tickets/${ticketKey}`, projectsOnly)).toBe(200)
    expect(await status(`/spaces/${knowledgeBaseId}`, projectsOnly)).toBe(200)
    expect(await status(`/spaces/${space.id}`, projectsOnly)).toBe(404)
    expect(await status(`/spaces/${space.id}/pages`, projectsOnly)).toBe(404)
    const found = await v1(context, 'get', '/search?q=narrowvisible', projectsOnly)
    const spaces = await v1(context, 'get', '/spaces', projectsOnly)
    expect(found.body.items).toEqual([])
    expect(spaces.body.items.map((item: { id: string }) => item.id)).not.toContain(space.id)
  })

  it('un jeton sans limite de cible atteint les deux', async () => {
    expect(await status('/projects/SANARR', unrestricted)).toBe(200)
    expect(await status(`/spaces/${space.id}`, unrestricted)).toBe(200)
  })
})
