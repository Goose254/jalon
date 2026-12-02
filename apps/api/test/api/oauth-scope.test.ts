import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AuthzService } from '../../src/authz/authz.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { joinSpace, newPage, newSpace, purgeSpaces, restrict, user } from '../support/documents.js'
import { call, connect } from '../support/mcp.js'
import { listenAsOrigin, purgeOAuth, seedConnection } from '../support/oauth.js'
import { purgePeople, send } from '../support/people.js'
import { createIssue, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'

const SUFFIX = '@oauthscope.example.com'

describe("connexion d'assistant : la portée choisie vaut pour chaque outil", () => {
  let context: AccountsContext
  let baseUrl: string
  let world: TicketWorld
  let readOnly: Client
  let limited: Client
  let outsider: Client
  let readOnlyToken = ''
  let ticketKey = ''
  let otherTicketKey = ''
  let spaceId = ''
  let otherSpaceId = ''
  let pageId = ''
  let listedPageId = ''
  let unlistedPageId = ''

  beforeAll(async () => {
    context = await createAccountsApp()
    baseUrl = await listenAsOrigin(context)
    world = await seedTicketWorld(context, SUFFIX, 'OSA')
    const other = await send(context, world.admin, 'post', '/api/projects', {
      key: 'OSB',
      name: 'Projet OSB',
    })
    const otherProjectId = other.body.id as string
    await grantRole(context.prisma, user(world.member), 'project-member', otherProjectId)
    await context.app.get(AuthzService).bumpVersion()
    ticketKey = (await createIssue(context, world, world.lead, { title: 'Cible commune' })).body
      .key as string
    const otherWorld = { ...world, base: `/api/projects/${otherProjectId}` }
    const otherTypes = (await send(context, world.admin, 'get', `${otherWorld.base}/workflow`))
      .body as { types: { id: string; name: string }[] }
    otherTicketKey = (
      await send(context, world.admin, 'post', `${otherWorld.base}/issues`, {
        typeId: otherTypes.types.find((type) => type.name === 'Tâche')?.id,
        title: 'Cible commune ailleurs',
      })
    ).body.key as string

    spaceId = (await newSpace(context, 'OSS', world.admin)).id
    otherSpaceId = (await newSpace(context, 'OST', world.admin)).id
    await joinSpace(context, world.member, 'space-member', spaceId)
    await joinSpace(context, world.member, 'space-member', otherSpaceId)
    pageId = await newPage(context, spaceId, 'Page libre', null, world.admin)
    listedPageId = await newPage(context, spaceId, 'Page restreinte à elle', null, world.admin)
    unlistedPageId = await newPage(context, spaceId, 'Page restreinte sans elle', null, world.admin)
    await restrict(context, world.admin, listedPageId, 'view', [
      user(world.admin),
      user(world.member),
    ])
    await restrict(context, world.admin, unlistedPageId, 'view', [user(world.admin)])

    readOnlyToken = (await seedConnection(context, world.member.id, { access: 'read' })).access
    readOnly = await connect(baseUrl, readOnlyToken)
    limited = await connect(
      baseUrl,
      (
        await seedConnection(context, world.member.id, {
          access: 'write',
          limits: { projects: [world.projectId], spaces: [spaceId] },
        })
      ).access,
    )
    outsider = await connect(baseUrl, (await seedConnection(context, world.outsider.id)).access)
    expect(otherProjectId).toBeDefined()
  })

  afterAll(async () => {
    await Promise.all([readOnly.close(), limited.close(), outsider.close()])
    await purgeOAuth(context)
    await purgeSpaces(context, ['OSS', 'OST'])
    await purgePeople(context, SUFFIX, ['OSA', 'OSB'])
    await context.app.close()
  })

  it('en lecture seule, chaque outil qui écrit est refusé en 403, même là où la personne écrit', async () => {
    expect((await call(readOnly, 'jalon_get_ticket', { ticket: ticketKey })).isError).toBeFalsy()
    // Sans limites, la connexion lit l'autre projet de la personne : les refus plus bas viennent des limites.
    expect(
      (await call(readOnly, 'jalon_get_ticket', { ticket: otherTicketKey })).isError,
    ).toBeFalsy()
    expect(
      (await call(readOnly, 'jalon_get_page_tree', { spaceId: otherSpaceId })).isError,
    ).toBeFalsy()
    const writes: [string, Record<string, unknown>][] = [
      ['jalon_create_ticket', { project: 'OSA', type: 'Tâche', title: 'x' }],
      ['jalon_update_ticket', { ticket: ticketKey, title: 'x' }],
      ['jalon_transition_ticket', { ticket: ticketKey, status: 'En cours' }],
      ['jalon_add_comment', { ticket: ticketKey, body: 'x' }],
      ['jalon_create_page', { spaceId, title: 'x' }],
      ['jalon_update_page', { pageId, title: 'x' }],
      ['jalon_move_page', { pageId, parentId: null }],
      ['jalon_add_page_comment', { pageId, body: 'x' }],
    ]
    for (const [name, args] of writes) {
      const result = await call(readOnly, name, args)

      expect(result.isError, name).toBe(true)
      expect(result.structuredContent?.['error'], name).toMatchObject({ status: 403 })
    }
    const whoami = await call(readOnly, 'jalon_whoami')
    expect(whoami.structuredContent?.['connection']).toMatchObject({ access: 'read' })
    expect(whoami.structuredContent?.['narrowing'].permissions).toEqual([
      'page.read',
      'project.read',
    ])
  })

  it("limitée à un projet et un espace, la connexion n'atteint rien d'autre par aucun outil", async () => {
    const whoami = await call(limited, 'jalon_whoami')
    expect(whoami.structuredContent?.['projects'].map((p: { key: string }) => p.key)).toEqual([
      'OSA',
    ])
    expect(
      whoami.structuredContent?.['spaces'].map((space: { key: string }) => space.key).sort(),
    ).toEqual(['OSA', 'OSS'])
    expect(whoami.structuredContent?.['narrowing'].projects).toEqual(['OSA'])
    const search = await call(limited, 'jalon_search', { q: 'Cible commune', kind: 'all' })
    expect(
      search.structuredContent?.['items'].map((item: { key?: string }) => item.key).filter(Boolean),
    ).toEqual([ticketKey])
    const tickets = await call(limited, 'jalon_list_tickets', {})
    expect(
      tickets.structuredContent?.['items'].every((item: { key: string }) =>
        item.key.startsWith('OSA-'),
      ),
    ).toBe(true)
    const attempts: [string, Record<string, unknown>][] = [
      ['jalon_get_project', { project: 'OSB' }],
      ['jalon_get_ticket', { ticket: otherTicketKey }],
      ['jalon_list_comments', { ticket: otherTicketKey }],
      ['jalon_add_comment', { ticket: otherTicketKey, body: 'x' }],
      ['jalon_get_page_tree', { spaceId: otherSpaceId }],
      ['jalon_create_page', { spaceId: otherSpaceId, title: 'x' }],
    ]
    for (const [name, args] of attempts) {
      const result = await call(limited, name, args)

      expect(result.isError, name).toBe(true)
      expect(result.structuredContent?.['error'], name).toMatchObject({ status: 404 })
    }
    expect(
      (await call(limited, 'jalon_list_spaces')).structuredContent?.['items']
        .map((space: { key: string }) => space.key)
        .sort(),
    ).toEqual(['OSA', 'OSS'])
  })

  it('une référence vers un ticket hors limites reste du texte, comme pour qui ne le lit pas', async () => {
    const created = await call(limited, 'jalon_create_ticket', {
      project: 'OSA',
      type: 'Tâche',
      title: 'Références',
      description: `Voir ${ticketKey} et ${otherTicketKey}.`,
    })
    const number = Number(String(created.structuredContent?.['key']).split('-')[1])
    const stored = await context.prisma.issue.findFirstOrThrow({
      where: { projectId: world.projectId, number },
      select: { description: true },
    })
    const document = JSON.stringify(stored.description)

    expect(document).toContain(`"key":"${ticketKey}"`)
    expect(document).not.toContain(`"key":"${otherTicketKey}"`)
    expect(document).toContain(otherTicketKey)
  })

  it("une page restreinte qui liste la personne s'ouvre ; une page qui ne la liste pas reste cachée", async () => {
    const listed = await call(limited, 'jalon_get_page', { pageId: listedPageId })
    const unlisted = await call(limited, 'jalon_get_page', { pageId: unlistedPageId })
    const tree = await call(limited, 'jalon_get_page_tree', { spaceId })
    const titles = JSON.stringify(tree.structuredContent)

    expect(listed.isError).toBeFalsy()
    expect(unlisted.structuredContent?.['error']).toMatchObject({ status: 404 })
    expect(titles).toContain('Page restreinte à elle')
    expect(titles).not.toContain('Page restreinte sans elle')
  })

  it("la connexion d'une autre personne n'a que ses droits à elle", async () => {
    expect((await call(outsider, 'jalon_list_projects')).structuredContent?.['items']).toEqual([])
    expect(
      (await call(outsider, 'jalon_get_ticket', { ticket: ticketKey })).structuredContent?.[
        'error'
      ],
    ).toMatchObject({ status: 404 })
  })

  it("un jeton de connexion n'ouvre ni l'API publique ni les routes de session", async () => {
    const bearer = `Bearer ${readOnlyToken}`
    const v1 = await request(context.server()).get('/api/v1/projects').set('Authorization', bearer)
    const me = await request(context.server()).get('/api/auth/me').set('Authorization', bearer)
    const account = await request(context.server())
      .get('/api/account/assistants')
      .set('Authorization', bearer)

    expect([v1.status, me.status, account.status]).toEqual([401, 401, 401])
  })
})
