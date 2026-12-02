import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AuthzService } from '../../src/authz/authz.service.js'
import { narrowRequest, requestScope } from '../../src/authz/narrowing.js'
import { ToolTimeout } from '../../src/mcp/mcp-errors.js'
import { McpServerFactory } from '../../src/mcp/mcp-server.factory.js'
import type { McpTool } from '../../src/mcp/tool.types.js'
import { MCP_TOOLS } from '../../src/mcp/tools/index.js'
import { toConnectionNarrowing } from '../../src/oauth/connection-narrowing.js'
import type { Principal } from '../../src/security/principal.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call } from '../support/mcp.js'
import type { ToolResult } from '../support/mcp.js'
import { purgeOAuth, seedConnection } from '../support/oauth.js'
import { purgePeople } from '../support/people.js'
import { seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'

const SUFFIX = '@mcpguard.example.com'

/** Exécute `work` dans le contexte d'une requête, avec la restriction donnée posée ou aucune. */
const inRequest = <T>(
  narrowing: ReturnType<typeof toConnectionNarrowing> | null,
  work: () => Promise<T>,
): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    requestScope(null, null, () => {
      if (narrowing !== null) {
        narrowRequest(narrowing)
      }
      work().then(resolve, reject)
    })
  })

describe("connexion d'assistant : refus sans sa restriction, et trace de chaque écriture", () => {
  let context: AccountsContext
  let world: TicketWorld
  let principal: Principal
  let connectionId = ''

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedTicketWorld(context, SUFFIX, 'MCG')
    connectionId = (await seedConnection(context, world.member.id)).id
    principal = {
      userId: world.member.id,
      sessionId: '',
      isInstanceAdmin: false,
      connection: { id: connectionId, clientId: 'test', clientName: 'Garde', access: 'write' },
    }
  })

  afterAll(async () => {
    await purgeOAuth(context)
    await purgePeople(context, SUFFIX, ['MCG'])
    await context.app.close()
  })

  const own = (): ReturnType<typeof toConnectionNarrowing> =>
    toConnectionNarrowing(connectionId, world.member.id, 'write', null)

  /** Un client du SDK relié en mémoire au serveur MCP de ce principal. */
  const linked = async (): Promise<Client> => {
    const server = context.app.get(McpServerFactory).create(principal)
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
    await server.connect(serverSide)
    const client = new Client({ name: 'jalon-test', version: '1.0.0' })
    await client.connect(clientSide)

    return client
  }

  const statusOf = (result: ToolResult): unknown => result.structuredContent?.['error']?.['status']

  it('sans contexte de requête, un outil et une ressource refusent', async () => {
    const client = await linked()
    const tool = await call(client, 'jalon_list_projects')

    expect(tool.isError).toBe(true)
    expect(statusOf(tool)).toBe(403)
    await expect(client.readResource({ uri: 'jalon://ticket/MCG-1' })).rejects.toThrow()
    await client.close()
  })

  it("avec la restriction d'une autre connexion, ou sans restriction, un outil refuse", async () => {
    const other = toConnectionNarrowing(
      '00000000-0000-7000-8000-000000000001',
      world.member.id,
      'write',
      null,
    )
    const foreign = await inRequest(other, async () => call(await linked(), 'jalon_list_projects'))
    const bare = await inRequest(null, async () => call(await linked(), 'jalon_list_projects'))
    const narrowed = await inRequest(own(), async () => call(await linked(), 'jalon_list_projects'))

    expect([statusOf(foreign), statusOf(bare)]).toEqual([403, 403])
    expect(narrowed.isError).toBeUndefined()
  })

  it("l'évaluateur refuse aussi une connexion évaluée sans sa restriction", async () => {
    const authz = context.app.get(AuthzService)

    await expect(
      authz.check(principal, 'project.read', { projectId: world.projectId }),
    ).rejects.toThrow()
    await expect(
      inRequest(null, () => authz.check(principal, 'project.read', { projectId: world.projectId })),
    ).rejects.toThrow()
    expect(
      await inRequest(own(), () =>
        authz.check(principal, 'project.read', { projectId: world.projectId }),
      ),
    ).toBe('allow')
  })

  /** Remplace le travail d'un outil le temps d'un appel. */
  const withRun = async <T>(
    name: string,
    run: McpTool['run'],
    work: () => Promise<T>,
  ): Promise<T> => {
    const tool = MCP_TOOLS.find((candidate) => candidate.name === name)!
    const original = tool.run
    tool.run = run
    try {
      return await work()
    } finally {
      tool.run = original
    }
  }

  const outcomes = async (since: Date): Promise<unknown[]> =>
    (
      await context.prisma.auditEvent.findMany({
        where: { action: 'mcp.write', actorId: world.member.id, createdAt: { gte: since } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      })
    ).map((event) => (event.data as Record<string, unknown>)['outcome'])

  it("chaque appel d'un outil d'écriture laisse une trace avec son issue", async () => {
    const since = new Date()
    const create = { project: 'MCG', type: 'Tâche', title: 'Écrit par la garde' }
    await inRequest(own(), async () => {
      const client = await linked()
      await call(client, 'jalon_create_ticket', create)
      await call(client, 'jalon_create_ticket', { ...create, project: 'INCONNU' })
      await withRun(
        'jalon_create_ticket',
        () => Promise.reject(new ToolTimeout()),
        () => call(client, 'jalon_create_ticket', create),
      )
      await withRun(
        'jalon_create_ticket',
        () => Promise.resolve({ text: 'x', data: { blob: 'x'.repeat(2_000_000) } }),
        () => call(client, 'jalon_create_ticket', create),
      )
      await call(client, 'jalon_list_projects')
    })

    expect(await outcomes(since)).toEqual(['ok', 'error', 'timeout', 'response_too_large'])
  })
})
