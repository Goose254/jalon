import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { importJira } from '../../src/cli/import-jira.js'
import { seedProjectWorkflow } from '../../src/workflow/workflow-seed.repo.js'
import { storedFiles } from '../support/content.js'
import { ALICE } from '../support/fake-jira/fake-jira-data.js'
import { FAKE_EMAIL, FAKE_TOKEN } from '../support/fake-jira/fake-jira.js'
import { createJalonUsers, startHarness, STANDARD_MAPPING } from '../support/jira-import.js'
import type { ImportHarness } from '../support/jira-import.js'

describe('import Jira : relance, blocages et échec', () => {
  let h: ImportHarness

  const totals = async (): Promise<Record<string, number>> => ({
    issues: await h.prisma.issue.count({ where: { project: { key: { in: ['ORC', 'BEE'] } } } }),
    comments: await h.prisma.issueComment.count(),
    attachments: await h.prisma.issueAttachment.count(),
    links: await h.prisma.issueLink.count(),
    changes: await h.prisma.issueChange.count(),
    labels: await h.prisma.label.count(),
    fields: await h.prisma.customField.count(),
    options: await h.prisma.customFieldOption.count(),
    statuses: await h.prisma.issueStatus.count(),
    types: await h.prisma.issueType.count(),
    watchers: await h.prisma.issueWatcher.count(),
    refs: await h.prisma.externalRef.count({ where: { source: h.source } }),
    files: (await storedFiles()).length,
  })

  beforeAll(async () => {
    h = await startHarness()
  })

  afterAll(async () => {
    await h.close()
  })

  beforeEach(async () => {
    h.fake.reset()
    await h.reset()
    await createJalonUsers(h.prisma)
  })

  it("une relance n'importe rien deux fois", async () => {
    const first = await h.run({ apply: true }, STANDARD_MAPPING)
    const once = await totals()
    const second = await h.run({ apply: true }, STANDARD_MAPPING)

    expect(first.code).toBe(0)
    expect(second.code).toBe(0)
    expect(await totals()).toEqual(once)
    expect(second.lines.join('\n')).toContain('Tickets: 0 to import, 5 already imported')
    expect(second.lines.join('\n')).toContain(
      'Written: 0 tickets, 0 comments, 0 attachments, 0 links',
    )
    expect(await h.prisma.project.count({ where: { key: { in: ['ORC', 'BEE'] } } })).toBe(2)
  })

  it('une relance donne sa base de connaissances à un projet importé sans elle, une seule fois', async () => {
    await h.run({ apply: true }, STANDARD_MAPPING)
    await h.prisma.space.deleteMany({ where: { project: { key: { in: ['ORC', 'BEE'] } } } })

    const second = await h.run({ apply: true }, STANDARD_MAPPING)
    const third = await h.run({ apply: true }, STANDARD_MAPPING)

    expect(second.code).toBe(0)
    expect(third.code).toBe(0)
    expect(
      (
        await h.prisma.space.findMany({
          where: { project: { key: { in: ['ORC', 'BEE'] } } },
          select: { key: true },
          orderBy: { key: 'asc' },
        })
      ).map((space) => space.key),
    ).toEqual(['BEE', 'ORC'])
  })

  it('importe seulement ce qui est nouveau : un ticket, un commentaire, et recompte le compteur', async () => {
    await h.run({ apply: true }, STANDARD_MAPPING)
    const before = await totals()
    h.fake.site.issues.push({
      id: '10008',
      key: 'ORC-8',
      fields: {
        ...h.fake.site.issues[0]?.fields,
        summary: 'Nouveau ticket',
        description: null,
        parent: null,
        issuelinks: [],
        attachment: [],
        labels: [],
        created: '2024-04-01T10:00:00.000+0000',
        updated: '2024-04-01T10:00:00.000+0000',
        issuetype: { name: 'Bug' },
      },
    })
    h.fake.site.comments['ORC-3'] = [
      ...(h.fake.site.comments['ORC-3'] ?? []),
      {
        id: '8099',
        author: ALICE,
        body: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'colibri observé' }] }],
        },
        created: '2024-04-02T10:00:00.000+0000',
        updated: '2024-04-02T10:00:00.000+0000',
      },
    ]

    const result = await h.run({ apply: true }, STANDARD_MAPPING)
    const after = await totals()

    expect(result.code).toBe(0)
    expect(after['issues']).toBe((before['issues'] ?? 0) + 1)
    expect(after['comments']).toBe((before['comments'] ?? 0) + 1)
    expect(after['attachments']).toBe(before['attachments'])
    expect(after['links']).toBe(before['links'])
    expect(after['files']).toBe(before['files'])
    const project = await h.prisma.project.findUniqueOrThrow({ where: { key: 'ORC' } })
    expect(
      (await h.prisma.projectIssueCounter.findUniqueOrThrow({ where: { projectId: project.id } }))
        .lastNumber,
    ).toBe(8)
    const found = await h.prisma
      .$queryRaw`SELECT 1 FROM issue_search s JOIN issue i ON i.id = s.issue_id WHERE i.project_id = ${project.id}::uuid AND s.tsv @@ plainto_tsquery('jalon_french', 'colibri')`
    expect(found).toHaveLength(1)
  })

  it("crée un lien vers un projet importé lors d'une exécution précédente", async () => {
    await h.run({ apply: true, projects: ['ORC'] }, STANDARD_MAPPING)
    expect(
      await h.prisma.issueLink.count({
        where: { source: { project: { key: 'ORC' } }, target: { project: { key: 'BEE' } } },
      }),
    ).toBe(0)

    await h.run({ apply: true, projects: ['BEE'] }, STANDARD_MAPPING)

    const link = await h.prisma.issueLink.findFirstOrThrow({
      include: { source: true, target: true },
      where: { target: { project: { key: 'BEE' } } },
    })
    expect([link.type, link.source.number, link.target.number]).toEqual(['blocks', 7, 1])
  })

  it("n'ouvre aucun compte, n'envoie aucun courrier et ne notifie personne", async () => {
    const users = await h.prisma.user.count()
    const mails = h.mail.sent.length

    await h.run({ apply: true }, STANDARD_MAPPING)

    expect(await h.prisma.user.count()).toBe(users)
    expect(h.mail.sent).toHaveLength(mails)
    expect(
      await h.prisma.notification.count({
        where: { issue: { project: { key: { in: ['ORC', 'BEE'] } } } },
      }),
    ).toBe(0)
    expect(
      await h.prisma.invitation.count({
        where: { email: { endsWith: '@jira-import.example.com' } },
      }),
    ).toBe(0)
  })

  it("nomme le point d'accès quand une réponse de Jira n'a pas la forme attendue, sans rien écrire", async () => {
    h.fake.site.comments['ORC-3'] = [{ id: 8005, body: 'x' }]
    const before = await totals()

    const result = await h.run({}, STANDARD_MAPPING)
    const output = result.lines.join('\n')

    expect(result.code).toBe(1)
    expect(output).toContain('Unexpected response from GET /rest/api/3/issue/ORC-3/comment: ')
    expect(output).toContain('comments.0.id')
    expect(output).not.toContain('Status: imported')
    expect(await totals()).toEqual(before)
  })

  it('bloque un projet dont la clé existe déjà sans venir de Jira, sans rien y écrire, et importe les autres', async () => {
    const created = await h.prisma.$transaction(async (tx) => {
      const project = await tx.project.create({ data: { key: 'ORC', name: 'Projet local' } })
      await seedProjectWorkflow(tx, project.id)

      return project
    })

    const result = await h.run({ apply: true }, STANDARD_MAPPING)
    const output = result.lines.join('\n')

    expect(result.code).toBe(1)
    expect(output).toContain('== Project ORC ==\nStatus: blocked')
    expect(output).toContain(
      'the key ORC is already used by a Jalon project that was not imported from this site',
    )
    expect(await h.prisma.issue.count({ where: { projectId: created.id } })).toBe(0)
    expect(await h.prisma.project.findUniqueOrThrow({ where: { key: 'ORC' } })).toMatchObject({
      name: 'Projet local',
    })
    expect(await h.prisma.issue.count({ where: { project: { key: 'BEE' } } })).toBe(2)
    expect(output).toContain('Status: imported')
  })

  it('bloque un projet dont un numéro de ticket est déjà pris par un ticket qui ne vient pas de Jira', async () => {
    await h.run({ apply: true }, STANDARD_MAPPING)
    const project = await h.prisma.project.findUniqueOrThrow({ where: { key: 'ORC' } })
    const type = await h.prisma.issueType.findFirstOrThrow({ where: { projectId: project.id } })
    const status = await h.prisma.issueStatus.findFirstOrThrow({ where: { projectId: project.id } })
    await h.prisma.issue.create({
      data: {
        projectId: project.id,
        number: 8,
        typeId: type.id,
        statusId: status.id,
        title: 'Créé à la main',
      },
    })
    h.fake.site.issues.push({
      id: '10008',
      key: 'ORC-8',
      fields: {
        ...h.fake.site.issues[0]?.fields,
        description: null,
        parent: null,
        issuelinks: [],
        attachment: [],
        labels: [],
        issuetype: { name: 'Bug' },
      },
    })
    const before = await totals()

    const result = await h.run({ apply: true }, STANDARD_MAPPING)

    expect(result.code).toBe(1)
    expect(result.lines.join('\n')).toContain(
      'ORC-8: the number is already used in Jalon by a ticket that was not imported from this site',
    )
    expect(await totals()).toEqual(before)
  })

  it('un échec de la base ne laisse aucun projet à demi importé et efface les fichiers rangés', async () => {
    await h.prisma.$executeRawUnsafe(
      `CREATE OR REPLACE FUNCTION jira_import_test_fail() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'echec de test'; END; $$ LANGUAGE plpgsql`,
    )
    await h.prisma.$executeRawUnsafe(
      `CREATE TRIGGER jira_import_test_fail BEFORE INSERT ON issue_search FOR EACH ROW EXECUTE FUNCTION jira_import_test_fail()`,
    )
    let result: Awaited<ReturnType<typeof h.run>>
    try {
      result = await h.run({ apply: true, projects: ['ORC'] }, STANDARD_MAPPING)
    } finally {
      await h.prisma.$executeRawUnsafe('DROP TRIGGER jira_import_test_fail ON issue_search')
      await h.prisma.$executeRawUnsafe('DROP FUNCTION jira_import_test_fail()')
    }

    expect(result.code).toBe(1)
    expect(result.lines.join('\n')).toContain('Status: failed')
    expect(result.lines.join('\n')).toContain('the project was rolled back')
    expect(await h.prisma.project.count({ where: { key: 'ORC' } })).toBe(0)
    expect(await h.prisma.issueAttachment.count()).toBe(0)
    expect(await h.prisma.externalRef.count({ where: { source: h.source } })).toBe(0)
    expect(await storedFiles()).toEqual([])

    const retry = await h.run({ apply: true, projects: ['ORC'] }, STANDARD_MAPPING)
    expect(retry.code).toBe(0)
    expect(await h.prisma.issue.count({ where: { project: { key: 'ORC' } } })).toBe(5)
  })

  it('un téléchargement qui échoue défait le projet, efface les fichiers déjà rangés et laisse les autres projets', async () => {
    h.fake.site.failingFiles.push('9003')

    const result = await h.run({ apply: true }, STANDARD_MAPPING)
    const output = result.lines.join('\n')

    expect(result.code).toBe(1)
    expect(output).toContain('Status: failed')
    expect(output).toContain('retries exhausted')
    expect(await h.prisma.project.count({ where: { key: 'ORC' } })).toBe(0)
    expect(await storedFiles()).toEqual([])
    expect(await h.prisma.issue.count({ where: { project: { key: 'BEE' } } })).toBe(2)
  })

  it('la commande refuse sans écrire quand le fichier de correspondance vise une adresse inconnue, sans la reprendre', async () => {
    const lines: string[] = []
    const { writeFile } = await import('node:fs/promises')
    const path = `${h.dir}/bad.json`
    await writeFile(path, JSON.stringify({ 'acc-alice': 'inconnu@jira-import.example.com' }))

    const code = await importJira(
      h.moduleRef,
      {
        options: {
          site: h.fake.origin,
          projects: [],
          mappingPath: path,
          mappingTemplatePath: null,
          apply: true,
        },
        email: FAKE_EMAIL,
        token: FAKE_TOKEN,
        requestsPerSecond: 50,
      },
      (line) => lines.push(line),
    )

    expect(code).toBe(1)
    expect(lines.join('\n')).toContain(
      'Refused: The mapping file points these Jira accounts to an address with no Jalon user: acc-alice',
    )
    expect(lines.join('\n')).not.toContain('inconnu@')
    expect(await h.prisma.project.count({ where: { key: { in: ['ORC', 'BEE'] } } })).toBe(0)
  })

  it("la commande refuse un jeton refusé par Jira sans l'afficher", async () => {
    const lines: string[] = []

    const code = await importJira(
      h.moduleRef,
      {
        options: {
          site: h.fake.origin,
          projects: [],
          mappingPath: null,
          mappingTemplatePath: null,
          apply: false,
        },
        email: FAKE_EMAIL,
        token: 'mauvais-jeton-secret',
        requestsPerSecond: 50,
      },
      (line) => lines.push(line),
    )

    expect(code).toBe(1)
    expect(lines.join('\n')).toContain(
      'Refused: Jira request failed (HTTP 401) on GET /rest/api/3/myself',
    )
    expect(lines.join('\n')).not.toContain('mauvais-jeton-secret')
  })
})
