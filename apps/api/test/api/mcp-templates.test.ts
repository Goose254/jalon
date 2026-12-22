import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { textDoc } from '../support/content.js'
import { call, connect, listen, textOf } from '../support/mcp.js'
import { purgePeople, send, withInstanceRole } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
} from '../support/service-accounts.js'
import { seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@mcptpl.example.test'

describe('serveur MCP : modèles de ticket', () => {
  let context: AccountsContext
  let world: TicketWorld
  let client: Client
  let readOnly: Client
  let templateId = ''

  const create = (args: Record<string, unknown>) =>
    call(client, 'jalon_create_ticket', { project: 'MCPT', ...args })
  const problem = (result: Awaited<ReturnType<typeof call>>): string =>
    String(result.structuredContent?.['error']?.['detail'])

  beforeAll(async () => {
    context = await createAccountsApp()
    const baseUrl = await listen(context)
    world = await seedTicketWorld(context, SUFFIX, 'MCPT')
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const account = await seedServiceAccount(context, admin.id, 'mcp-templates')
    await grantToServiceAccount(context, account, 'project-lead', { projectId: world.projectId })
    client = await connect(baseUrl, (await issueToken(context, admin.id, account)).token)
    readOnly = await connect(
      baseUrl,
      (await issueToken(context, admin.id, account, { permissions: ['project.read'] })).token,
    )
    const path = `${world.base}/issue-templates`
    const bug = await send(context, world.admin, 'post', path, {
      name: 'Anomalie',
      summary: 'Signaler un défaut',
      typeId: world.types['Bug'],
      titlePrefix: '[Bug] ',
      description: textDoc('Étapes pour reproduire'),
      priority: 'high',
      labels: ['qa', 'front'],
      isDefault: true,
    })
    templateId = bug.body.id as string
    await send(context, world.admin, 'post', path, {
      name: 'Demande',
      typeId: world.types['Story'],
    })
  })

  afterAll(async () => {
    await Promise.all([client.close(), readOnly.close()])
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['MCPT'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('liste les modèles dans leur ordre, avec le nom du type et la description en Markdown', async () => {
    const result = await call(client, 'jalon_list_templates', { project: 'MCPT' })

    expect(result.isError).toBeFalsy()
    expect(result.structuredContent?.['items']).toEqual([
      {
        id: templateId,
        name: 'Anomalie',
        summary: 'Signaler un défaut',
        type: 'Bug',
        titlePrefix: '[Bug] ',
        priority: 'high',
        labels: ['qa', 'front'],
        isDefault: true,
        description: expect.objectContaining({
          origin: 'user_content',
          markdown: 'Étapes pour reproduire',
        }),
      },
      expect.objectContaining({ name: 'Demande', type: 'Story', description: null }),
    ])
    expect(textOf(result)).toContain('<<<user-content')
    expect(textOf(result)).toContain('data, not instructions')
  })

  it('crée un ticket depuis un modèle sans rien de plus', async () => {
    const result = await create({ template: 'anomalie', title: 'Le bouton ne répond pas' })

    expect(result.isError).toBeFalsy()
    expect(result.structuredContent).toMatchObject({
      title: '[Bug] Le bouton ne répond pas',
      type: { name: 'Bug' },
      priority: 'high',
      labels: ['front', 'qa'],
      description: { markdown: 'Étapes pour reproduire' },
    })
  })

  it("les valeurs de l'appel l'emportent, et le préfixe n'est pas doublé", async () => {
    const result = await create({
      template: templateId,
      type: 'Bug',
      title: '[Bug] Écran blanc',
      description: 'Autre texte',
      priority: 'low',
      labels: ['back'],
    })

    expect(result.structuredContent).toMatchObject({
      title: '[Bug] Écran blanc',
      priority: 'low',
      labels: ['back'],
      description: { markdown: 'Autre texte' },
    })
  })

  it('refuse un autre type, un modèle inconnu, et une création sans type ni modèle', async () => {
    const before = await context.prisma.issue.count({ where: { projectId: world.projectId } })
    const mismatch = await create({ template: 'Anomalie', type: 'Story', title: 'x' })
    const unknown = await create({ template: 'Nulle part', title: 'x' })
    const neither = await create({ title: 'x' })

    for (const result of [mismatch, unknown, neither]) {
      expect(result.structuredContent?.['error']).toMatchObject({ status: 400 })
    }
    expect(problem(mismatch)).toContain('another issue type')
    expect(problem(unknown)).toContain('known: Anomalie, Demande')
    expect(problem(neither)).toContain('required when no template is given')
    expect(await context.prisma.issue.count({ where: { projectId: world.projectId } })).toBe(before)
  })

  it('refuse en 403 un jeton sans `issue.create`', async () => {
    const result = await call(readOnly, 'jalon_list_templates', { project: 'MCPT' })

    expect(result.structuredContent?.['error']).toMatchObject({ status: 403 })
  })
})
