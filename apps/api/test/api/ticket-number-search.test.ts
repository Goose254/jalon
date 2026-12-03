import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@numsearch-a.example.test'
const OTHER = '@numsearch-b.example.test'
const HIDDEN = '@numsearch-c.example.test'

describe("recherche d'un ticket par son numéro", () => {
  let context: AccountsContext
  let a: TicketWorld
  let b: TicketWorld
  let hidden: TicketWorld
  let reader: Person

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, ['NSA'])
    await purgeTickets(context, OTHER, ['NSB'])
    await purgeTickets(context, HIDDEN, ['NSC'])
    await flushTestValkey(context.valkey.client)
  })

  /** Trois projets avec sept tickets chacun ; `reader` lit A et B, jamais C. */
  const seed = async (): Promise<void> => {
    a = await seedTicketWorld(context, SUFFIX, 'NSA')
    b = await seedTicketWorld(context, OTHER, 'NSB')
    hidden = await seedTicketWorld(context, HIDDEN, 'NSC')
    reader = a.member
    await grantRole(context.prisma, { type: 'user', id: reader.id }, 'project-viewer', b.projectId)
    for (const world of [a, b, hidden]) {
      for (let index = 1; index <= 7; index += 1) {
        await createIssue(context, world, world.admin, {
          title: `Ticket ordinaire ${String(index)}`,
        })
      }
    }
  }
  const find = async (who: Person, query: string, extra = ''): Promise<string[]> => {
    const response = await send(
      context,
      who,
      'get',
      `/api/search?q=${encodeURIComponent(query)}${extra}`,
    )
    expect(response.status, query).toBe(200)

    return (response.body as { results: { key: string }[] }).results.map((hit) => hit.key)
  }

  it('un numéro seul trouve ce ticket dans tous les projets lisibles, avant les résultats du texte', async () => {
    await seed()
    await createIssue(context, a, a.admin, { title: 'Le 7 portes ouvertes' })

    const keys = await find(reader, '7')

    expect(keys.slice(0, 2)).toEqual(['NSA-7', 'NSB-7'])
    expect(keys).not.toContain('NSC-7')
    expect(keys).toContain('NSA-8')
    expect(await find(reader, '#7')).toEqual(keys)
  })

  it('accepte la clé collée, séparée ou en minuscules, et limite au projet de cette clé', async () => {
    await seed()

    for (const query of ['NSB7', 'nsb 7', 'NSB-7', 'nsb #7']) {
      expect(await find(reader, query), query).toEqual(['NSB-7'])
    }
    expect(await find(reader, 'NSC-7')).toEqual([])
    expect(await find(reader, '3000')).toEqual([])
  })

  it("dans un projet, le numéro seul désigne d'abord le ticket de ce projet", async () => {
    await seed()

    const keys = await find(reader, '7', `&context=${b.projectId}`)

    expect(keys.slice(0, 2)).toEqual(['NSB-7', 'NSA-7'])
  })

  it("un numéro qui n'existe que dans un projet illisible ne se distingue pas d'un numéro inexistant", async () => {
    await seed()
    await createIssue(context, hidden, hidden.admin, { title: 'Huitième caché' })

    const hiddenOnly = await send(context, reader, 'get', '/api/search?q=8')
    const absent = await send(context, reader, 'get', '/api/search?q=9999')

    expect(hiddenOnly.body).toEqual({ results: [] })
    expect(JSON.stringify(hiddenOnly.body)).not.toContain('NSC')
    expect(absent.body).toEqual({ results: [] })
    const outsider = await send(context, hidden.outsider, 'get', '/api/search?q=7')
    expect(outsider.body).toEqual({ results: [] })
  })

  it("l'ancienne clé d'un ticket déplacé le trouve encore", async () => {
    await seed()
    const moved = await context.prisma.issue.findFirstOrThrow({
      where: { projectId: b.projectId, number: 3 },
      select: { id: true },
    })
    await context.prisma.issueRedirect.create({
      data: { issueId: moved.id, oldProjectId: a.projectId, oldNumber: 40 },
    })

    expect(await find(reader, 'NSA-40')).toEqual(['NSB-3'])
    expect(await find(reader, '40')).toEqual(['NSB-3'])
  })

  it('un ticket archivé reste trouvé par son numéro, marqué comme archivé', async () => {
    await seed()
    await context.prisma.issue.updateMany({
      where: { projectId: a.projectId, number: 5 },
      data: { archivedAt: new Date() },
    })

    const response = await send(context, reader, 'get', '/api/search?q=5')

    expect(response.body.results[0]).toMatchObject({ key: 'NSA-5', archived: true })
  })

  it('le filtre texte de la liste suit la même règle, dans un projet et sur tous les projets', async () => {
    await seed()

    const inProject = await send(context, reader, 'get', `/api/projects/${a.projectId}/issues?q=7`)
    const across = await send(context, reader, 'get', '/api/issues?q=%237&sort=number&order=asc')
    const keyed = await send(context, reader, 'get', '/api/issues?q=nsb%207')

    expect(inProject.body.issues.map((issue: { key: string }) => issue.key)).toEqual(['NSA-7'])
    expect(across.body.issues.map((issue: { key: string }) => issue.key)).toEqual([
      'NSA-7',
      'NSB-7',
    ])
    expect(keyed.body.issues.map((issue: { key: string }) => issue.key)).toEqual(['NSB-7'])
  })
})
