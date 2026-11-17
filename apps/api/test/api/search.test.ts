import { readFileSync } from 'node:fs'

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { AuthzService } from '../../src/authz/authz.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { textDoc } from '../support/content.js'
import { person, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@search.example.test'
const KEYS = ['SRA', 'SRB']

type Hit = {
  key: string
  title: string
  titleMatches: { start: number; end: number }[]
  excerpt: { text: string; matches: { start: number; end: number }[] } | null
}

describe('recherche en texte intégral', () => {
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
    world = await seedTicketWorld(context, SUFFIX, 'SRA')
  }
  const find = async (who: Person, query: string): Promise<Hit[]> => {
    const response = await send(context, who, 'get', `/api/search?q=${encodeURIComponent(query)}`)
    expect(response.status, query).toBe(200)

    return (response.body as { results: Hit[] }).results
  }
  const keys = async (who: Person, query: string): Promise<string[]> =>
    (await find(who, query)).map((hit) => hit.key)

  describe('contenu cherché', () => {
    it('trouve le titre, la description et les commentaires, sans accents ni accord', async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Éléphant au bureau' })
      await createIssue(context, world, world.member, {
        title: 'Autre',
        description: textDoc('Les chevaux galopent à Noël'),
      })
      await createIssue(context, world, world.member, { title: 'Troisième' })
      await send(context, world.member, 'post', `${world.base}/issues/3/comments`, {
        body: textDoc('Le serveur a planté hier'),
      })

      expect(await keys(world.viewer, 'elephant')).toEqual(['SRA-1'])
      expect(await keys(world.viewer, 'ÉLÉPHANT')).toEqual(['SRA-1'])
      expect(await keys(world.viewer, 'cheval')).toEqual(['SRA-2'])
      expect(await keys(world.viewer, 'noel')).toEqual(['SRA-2'])
      expect(await keys(world.viewer, 'planter')).toEqual(['SRA-3'])
      expect(await keys(world.viewer, 'introuvable')).toEqual([])
    })

    it('classe le titre avant la description, puis les commentaires', async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Sans rapport' })
      await send(context, world.member, 'post', `${world.base}/issues/1/comments`, {
        body: textDoc('un souci de facture'),
      })
      await createIssue(context, world, world.member, {
        title: 'Autre',
        description: textDoc('une facture en retard'),
      })
      await createIssue(context, world, world.member, { title: 'Facture client' })

      expect(await keys(world.viewer, 'facture')).toEqual(['SRA-3', 'SRA-2', 'SRA-1'])
    })

    it('sert un extrait en texte brut avec les positions des passages, jamais du balisage ni du JSON', async () => {
      await seed()
      await createIssue(context, world, world.member, {
        title: 'Page',
        description: textDoc('Le script <b>galope</b> & "tourne" vite <script>alert(1)</script>'),
      })

      const [hit] = await find(world.viewer, 'galope')

      expect(hit?.excerpt?.text).toContain('<b>galope</b>')
      expect(hit?.excerpt?.matches).toHaveLength(1)
      const match = hit?.excerpt?.matches[0] as { start: number; end: number }
      expect(hit?.excerpt?.text.slice(match.start, match.end)).toBe('galope')
      expect(JSON.stringify(hit)).not.toContain('"type":"doc"')
      expect(hit?.excerpt?.text).not.toMatch(/[]/)
    })

    it("signale le passage du titre, et ne sert pas d'extrait quand seul le titre correspond", async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Facture client' })

      const [hit] = await find(world.viewer, 'client')

      expect(hit?.excerpt).toBeNull()
      expect(hit?.titleMatches).toEqual([{ start: 8, end: 14 }])
    })

    it('extrait un commentaire quand la description ne correspond pas', async () => {
      await seed()
      await createIssue(context, world, world.member, {
        title: 'Un ticket',
        description: textDoc('rien à voir'),
      })
      await send(context, world.member, 'post', `${world.base}/issues/1/comments`, {
        body: textDoc('on a retrouvé la panne du routeur'),
      })

      const [hit] = await find(world.viewer, 'routeur')

      expect(hit?.excerpt?.text).toContain('routeur')
    })

    it('met le texte à jour avec chaque écriture, et oublie un ticket supprimé', async () => {
      await seed()
      await createIssue(context, world, world.member, {
        title: 'Ancien titre',
        description: textDoc('vieille hypothèse'),
      })
      const comment = await send(context, world.member, 'post', `${world.base}/issues/1/comments`, {
        body: textDoc('ancien commentaire'),
      })

      expect(await keys(world.viewer, 'ancien')).toEqual(['SRA-1'])

      await send(context, world.member, 'patch', `${world.base}/issues/1`, {
        version: 1,
        title: 'Nouveau titre',
      })
      expect(await keys(world.viewer, 'nouveau')).toEqual(['SRA-1'])
      expect(await keys(world.viewer, 'hypothese')).toEqual(['SRA-1'])

      await send(context, world.member, 'patch', `${world.base}/issues/1`, {
        version: 2,
        description: textDoc('nouvelle idée'),
      })
      expect(await keys(world.viewer, 'nouvelle')).toEqual(['SRA-1'])
      expect(await keys(world.viewer, 'hypothese')).toEqual([])

      await send(
        context,
        world.member,
        'patch',
        `${world.base}/issues/1/comments/${comment.body.id}`,
        {
          body: textDoc('commentaire corrigé'),
        },
      )
      expect(await keys(world.viewer, 'corrige')).toEqual(['SRA-1'])
      expect(await keys(world.viewer, 'ancien')).toEqual([])

      await send(
        context,
        world.member,
        'delete',
        `${world.base}/issues/1/comments/${comment.body.id}`,
      )
      expect(await keys(world.viewer, 'corrige')).toEqual([])

      await send(context, world.admin, 'delete', `${world.base}/issues/1`)
      expect(await keys(world.viewer, 'nouveau')).toEqual([])
      expect(
        await context.prisma.issueSearch.count({ where: { projectId: world.projectId } }),
      ).toBe(0)
    })

    it('met en tête un ticket désigné par sa clé quand il est lisible', async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Premier' })
      await createIssue(context, world, world.member, {
        title: 'Mentionne SRA-1 partout',
        description: textDoc('SRA-1 SRA-1'),
      })

      const hits = await keys(world.viewer, 'sra-1')

      expect(hits[0]).toBe('SRA-1')
      expect(await keys(world.viewer, 'SRA-99')).toEqual([])
    })

    it('limite la recherche aux projets demandés', async () => {
      await seed()
      const other = await seedTicketWorld(context, `2${SUFFIX}`, 'SRB')
      const both = await person(context, `both${SUFFIX}`)
      await grantRole(
        context.prisma,
        { type: 'user', id: both.id },
        'project-viewer',
        world.projectId,
      )
      await grantRole(
        context.prisma,
        { type: 'user', id: both.id },
        'project-viewer',
        other.projectId,
      )
      await createIssue(context, world, world.member, { title: 'Budget annuel' })
      await createIssue(context, other, other.member, { title: 'Budget trimestriel' })

      const all = await send(context, both, 'get', '/api/search?q=budget')
      const one = await send(
        context,
        both,
        'get',
        `/api/search?q=budget&project=${other.projectId}`,
      )
      const unknown = await send(
        context,
        both,
        'get',
        '/api/search?q=budget&project=00000000-0000-7000-8000-000000000009',
      )

      expect((all.body as { results: Hit[] }).results).toHaveLength(2)
      expect((one.body as { results: Hit[] }).results.map((hit) => hit.key)).toEqual(['SRB-1'])
      expect(unknown.body).toEqual({ results: [] })
    })

    it('sert au plus 50 résultats', async () => {
      await seed()
      await context.prisma.$executeRaw`SELECT 1`
      const type = world.types['Tâche']
      const rows = Array.from({ length: 55 }, (_, index) => ({
        projectId: world.projectId,
        number: index + 1,
        typeId: type,
        statusId: world.statuses['À faire'],
        title: `Lot ${index + 1}`,
        reporterId: world.member.id,
      }))
      await context.prisma.issue.createMany({ data: rows })
      const created = await context.prisma.issue.findMany({
        where: { projectId: world.projectId },
        select: { id: true },
      })
      await context.prisma.$executeRaw`
        INSERT INTO "issue_search" ("issue_id", "project_id", "title")
        SELECT "id", "project_id", "title" FROM "issue" WHERE "project_id" = ${world.projectId}::uuid`

      expect(created).toHaveLength(55)
      expect(await find(world.viewer, 'lot')).toHaveLength(50)
    })
  })

  describe('saisie', () => {
    it('refuse une saisie trop courte, trop longue, absente ou avec un octet nul', async () => {
      await seed()

      for (const query of [
        '',
        '?q=',
        '?q=a',
        '?q=%20a%20',
        `?q=${'x'.repeat(201)}`,
        '?q=ab%00cd',
        '?q=ab&autre=1',
        '?q=ab&q=cd',
        '?q=ab&project=x',
      ]) {
        const response = await send(context, world.viewer, 'get', `/api/search${query}`)
        expect(response.status, query).toBe(400)
      }
      expect((await send(context, world.viewer, 'get', '/api/search?q=ab')).status).toBe(200)
      expect(
        (await send(context, world.viewer, 'get', `/api/search?q=${'x'.repeat(200)}`)).status,
      ).toBe(200)
    })

    it('traite guillemets, opérateurs, caractères spéciaux et saisies démesurées comme du texte', async () => {
      await seed()
      await createIssue(context, world, world.member, {
        title: "L'été d'O'Brien",
        description: textDoc('50% de remise'),
      })

      const inputs = [
        '"',
        "'",
        '"\'',
        "'; DROP TABLE issue; --",
        'a & b | !c',
        '(((',
        ')))',
        'a <-> b',
        ':*',
        'a:*',
        '\\',
        '%',
        '_%_',
        '-',
        '- -',
        'OR OR OR',
        '"unterminated',
        '{"$ne": 1}',
        'é'.repeat(200),
        `${'ab '.repeat(66)}`,
        '<script>alert(1)</script>',
        'abc',
      ]
      for (const raw of inputs) {
        const input = raw.length < 2 ? raw + raw : raw
        const response = await send(
          context,
          world.viewer,
          'get',
          `/api/search?q=${encodeURIComponent(input)}`,
        )
        expect(response.status, input).toBe(200)
      }
      expect(await keys(world.viewer, "O'Brien")).toEqual(['SRA-1'])
      expect(await keys(world.viewer, '"remise" -introuvable')).toEqual(['SRA-1'])
      expect(await context.prisma.issue.count({ where: { projectId: world.projectId } })).toBe(1)
    })

    it('retire du texte les repères de surlignage que la saisie ou le contenu porteraient', async () => {
      await seed()
      await createIssue(context, world, world.member, {
        title: 'Piège',
        description: textDoc('avant balise galope après'),
      })

      const [hit] = await find(world.viewer, 'galope')

      expect(hit?.excerpt?.text).toBe('avant balise galope après')
      expect(hit?.excerpt?.matches).toEqual([{ start: 13, end: 19 }])
    })
  })

  describe('visibilité', () => {
    it("ne sert rien d'un projet illisible, ni titre, ni extrait, ni clé", async () => {
      await seed()
      await createIssue(context, world, world.member, {
        title: 'Plan confidentiel',
        description: textDoc('le code secret est zorglub'),
      })
      await send(context, world.member, 'post', `${world.base}/issues/1/comments`, {
        body: textDoc('commentaire zorglub'),
      })

      for (const who of [world.outsider, world.admin]) {
        const seen = await find(who, 'zorglub')
        const found = (await send(context, who, 'get', '/api/search?q=SRA-1')).body as {
          results: Hit[]
        }
        if (who === world.admin) {
          expect(seen).toHaveLength(1)
        } else {
          expect(seen).toEqual([])
          expect(found.results).toEqual([])
          expect(JSON.stringify([seen, found])).not.toMatch(/confidentiel|zorglub|SRA/)
        }
      }
    })

    it("cesse de servir un projet dès que l'accès est perdu", async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Dossier zorglub' })
      expect(await keys(world.viewer, 'zorglub')).toEqual(['SRA-1'])

      await context.prisma.roleBinding.deleteMany({ where: { principalId: world.viewer.id } })
      await context.app.get(AuthzService).bumpVersion()

      expect(await find(world.viewer, 'zorglub')).toEqual([])
      expect(await find(world.viewer, 'SRA-1')).toEqual([])
      const scoped = await send(
        context,
        world.viewer,
        'get',
        `/api/search?q=zorglub&project=${world.projectId}`,
      )
      expect(scoped.body).toEqual({ results: [] })
    })
  })

  describe('remplissage des tickets existants', () => {
    it("le texte brut de la migration retrouve les textes et les libellés de mention d'un document", async () => {
      const migration = readFileSync(
        new URL(
          '../../prisma/migrations/20261117100300_filters_search_notifications/migration.sql',
          import.meta.url,
        ),
        'utf8',
      )
      const start = migration.indexOf('CREATE FUNCTION pg_temp.jalon_plain_text')
      const end = migration.indexOf('-- Remplissage')
      const document = {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Bonjour' },
              { type: 'mention', attrs: { userId: 'u', label: 'Zoé' } },
            ],
          },
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'élément' }] }],
              },
            ],
          },
        ],
      }

      const [row] = await context.prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(migration.slice(start, end))

        return tx.$queryRawUnsafe<{ text: string; matches: boolean }[]>(
          `SELECT pg_temp.jalon_plain_text($1::jsonb) AS text,
                  to_tsvector('jalon_french', pg_temp.jalon_plain_text($1::jsonb)) @@ websearch_to_tsquery('jalon_french', 'element') AS matches`,
          JSON.stringify(document),
        )
      })

      expect(row?.text).toBe('Bonjour Zoé élément')
      expect(row?.matches).toBe(true)
    })
  })
})
