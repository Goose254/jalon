import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { parseDocument, toPlainText } from '@jalon/editor'
import type { Document } from '@jalon/editor'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { storedFiles } from '../support/content.js'
import { createJalonUsers, startHarness, STANDARD_MAPPING } from '../support/jira-import.js'
import type { ImportHarness } from '../support/jira-import.js'
import { TEST_ATTACHMENTS_PATH } from '../support/test-env.js'

type Users = Awaited<ReturnType<typeof createJalonUsers>>

describe('import Jira : écriture et règles de correspondance', () => {
  let h: ImportHarness
  let users: Users
  let output: string

  const orc = (): Promise<{ id: string }> =>
    h.prisma.project.findUniqueOrThrow({ where: { key: 'ORC' }, select: { id: true } })
  const issue = async (number: number) => {
    const project = await orc()

    return h.prisma.issue.findUniqueOrThrow({
      where: { projectId_number: { projectId: project.id, number } },
      include: {
        type: true,
        status: true,
        labels: { include: { label: true } },
        parent: true,
        watchers: true,
        comments: { orderBy: { createdAt: 'asc' } },
        attachments: true,
        changes: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
      },
    })
  }
  const text = (value: unknown): string => toPlainText(value as Document)

  beforeAll(async () => {
    h = await startHarness()
    await h.reset()
    users = await createJalonUsers(h.prisma)
    const result = await h.run({ apply: true }, STANDARD_MAPPING)
    expect(result.code).toBe(0)
    output = result.lines.join('\n')
  })

  afterAll(async () => {
    await h.close()
  })

  it('garde les numéros, met le compteur après le plus grand et crée les deux projets', async () => {
    const project = await orc()
    const numbers = (
      await h.prisma.issue.findMany({
        where: { projectId: project.id },
        orderBy: { number: 'asc' },
      })
    ).map((row) => row.number)

    expect(numbers).toEqual([1, 2, 3, 5, 7])
    expect(
      (await h.prisma.projectIssueCounter.findUniqueOrThrow({ where: { projectId: project.id } }))
        .lastNumber,
    ).toBe(7)
    expect(await h.prisma.project.count({ where: { key: { in: ['ORC', 'BEE'] } } })).toBe(2)
    expect(await h.prisma.project.findUniqueOrThrow({ where: { key: 'ORC' } })).toMatchObject({
      name: 'Orchard',
      leadId: users.alice,
    })
  })

  it('donne à chaque projet importé sa base de connaissances, à sa clé', async () => {
    const spaces = await h.prisma.space.findMany({
      where: { project: { key: { in: ['ORC', 'BEE'] } } },
      select: { key: true, name: true },
      orderBy: { key: 'asc' },
    })

    expect(spaces.map((space) => space.key)).toEqual(['BEE', 'ORC'])
    expect(spaces.find((space) => space.key === 'ORC')?.name).toBe('Orchard')
  })

  it('garde les dates, les auteurs et les observateurs de Jira', async () => {
    const epic = await issue(1)
    const task = await issue(2)

    expect(epic.createdAt.toISOString()).toBe('2024-01-05T07:00:00.000Z')
    expect(epic.updatedAt.toISOString()).toBe('2024-02-01T10:30:00.000Z')
    expect(epic.reporterId).toBe(users.alice)
    expect(task.assigneeId).toBe(users.bob)
    expect(task.reporterId).toBeNull()
    expect(task.dueDate?.toISOString().slice(0, 10)).toBe('2024-03-15')
    expect(task.watchers.map((row) => row.userId).sort()).toEqual([users.alice, users.bob].sort())
  })

  it('apparie les types, statuts et priorités par nom et crée ce qui manque avec sa transition ouverte', async () => {
    const project = await orc()
    const task = await issue(2)
    const sub = await issue(5)

    expect(task.type.name).toBe('Tâche')
    expect(task.status.name).toBe('À faire')
    expect(task.priority).toBe('medium')
    expect((await issue(1)).priority).toBe('high')
    expect((await issue(3)).priority).toBe('lowest')
    expect(sub.type).toMatchObject({ name: 'Sous-tâche', isEpic: false, isSubtask: true })
    expect(sub.status).toMatchObject({ name: 'Blocked', category: 'in_progress' })
    const transition = await h.prisma.workflowTransition.findFirst({
      where: { projectId: project.id, toStatusId: sub.statusId },
    })
    expect(transition).toMatchObject({ fromStatusId: null, name: 'Blocked' })
    expect(
      await h.prisma.workflowTransitionRole.count({ where: { transitionId: transition?.id } }),
    ).toBe(0)
    expect((await issue(3)).status).toMatchObject({ name: 'Terminé', category: 'done' })
    expect(await h.prisma.issueStatus.count({ where: { projectId: project.id } })).toBe(5)
  })

  it("garde le parent epic, rattache la sous-tâche à son ticket, lit le lien d'epic", async () => {
    expect((await issue(2)).parent?.number).toBe(1)
    expect((await issue(5)).parent?.number).toBe(2)
    expect((await issue(7)).parent?.number).toBe(1)
    expect((await issue(1)).type.isEpic).toBe(true)
  })

  it('met la mention du déclarant non relié en tête de la description, sans rien perdre', async () => {
    const task = await issue(2)

    expect(text(task.description)).toContain('Importé de Jira, auteur : Carol Unmapped')
    expect(text(task.description)).toContain('Trier les pommes avant la livraison')
    expect(text(task.description).indexOf('Importé de Jira')).toBeLessThan(
      text(task.description).indexOf('Trier'),
    )
    expect(text((await issue(5)).description)).toBe('Importé de Jira, auteur : Dan Left Empty')
    expect((await issue(3)).description).toBeNull()
  })

  it('convertit la description riche en un document valide, avec référence de ticket, mention et lien sûr', async () => {
    const epic = await issue(1)

    expect(parseDocument(epic.description).ok).toBe(true)
    const body = JSON.stringify(epic.description)
    expect(body).toContain('"issueRef"')
    expect(body).toContain('"key":"ORC-2"')
    expect(body).toContain(h.fake.origin.length > 0 ? '"mention"' : '')
    expect(body).not.toContain('javascript:')
    expect(text(epic.description)).toContain('Nom | Valeur')
    expect(text(epic.description)).toContain('[Fichier joint : schema.png]')
    expect(text(epic.description)).toContain('@Carol Unmapped')
    expect(text(epic.description)).toContain('IN REVIEW')
  })

  it("reprend les commentaires avec leur date, leur auteur et la mention d'attribution", async () => {
    const comments = (await issue(2)).comments

    expect(comments.map((comment) => comment.createdAt.toISOString())).toEqual([
      '2024-01-11T10:00:00.000Z',
      '2024-01-12T11:00:00.000Z',
      '2024-01-14T11:00:00.000Z',
    ])
    expect(comments.map((comment) => comment.authorId)).toEqual([users.alice, null, null])
    expect(comments[1]?.editedAt?.toISOString()).toBe('2024-01-13T12:00:00.000Z')
    expect(comments[0]?.editedAt).toBeNull()
    expect(text(comments[0]?.body)).toContain('@Bob Stone')
    expect(JSON.stringify(comments[0]?.body)).toContain(users.bob)
    expect(text(comments[1]?.body)).toBe(
      'Importé de Jira, auteur : Carol Unmapped\nLes poires attendront',
    )
    expect(text(comments[2]?.body)).toContain('auteur : Dan Left Empty')
  })

  it('range les étiquettes sans doublon de casse et les champs personnalisés selon leur genre', async () => {
    const project = await orc()
    const fields = await h.prisma.customField.findMany({
      where: { projectId: project.id },
      include: { options: true },
      orderBy: { position: 'asc' },
    })

    expect((await issue(1)).labels.map((entry) => entry.label.name)).toEqual(['fruit'])
    expect(fields.map((field) => [field.name, field.kind])).toEqual([
      ['Story point estimate', 'number'],
      ['Severity', 'select'],
      ['Components tags', 'multi_select'],
      ['Release date', 'date'],
      ['Notes', 'long_text'],
      ['Owner team', 'text'],
    ])
    const key = (name: string): string => fields.find((field) => field.name === name)?.key ?? ''
    const option = (name: string, label: string): string =>
      fields.find((field) => field.name === name)?.options.find((entry) => entry.label === label)
        ?.id ?? ''
    expect((await issue(2)).custom).toEqual({
      [key('Story point estimate')]: 5,
      [key('Severity')]: option('Severity', 'Major'),
      [key('Components tags')]: [
        option('Components tags', 'alpha'),
        option('Components tags', 'beta'),
      ],
      [key('Release date')]: '2024-05-01',
      [key('Notes')]: 'Notes en plusieurs mots',
      [key('Owner team')]: 'Equipe verger',
    })
    expect((await issue(3)).custom).toEqual({ [key('Story point estimate')]: 3 })
  })

  it('ajoute les champs sans équivalent à la description sous « Champs Jira » et ignore le rang', async () => {
    const description = text((await issue(2)).description)

    expect(description).toContain('Champs Jira')
    expect(description).toContain('Reviewer : Alice Martin')
    expect(description).not.toContain('0|i0001')
  })

  it('écrit l historique : ligne created, champs connus et lignes jira:', async () => {
    const changes = (await issue(2)).changes.filter(
      (row) => row.field !== 'attachment' && row.field !== 'link',
    )
    const fields = changes.map((row) => row.field)

    expect(fields).toEqual([
      'created',
      'status',
      'assignee',
      'priority',
      'title',
      'labels',
      'dueDate',
      'status',
      'type',
      'parent',
      'description',
      'parent',
      'jira:Team',
      'jira:Checklist',
    ])
    expect(changes[0]).toMatchObject({ actorId: null, before: null })
    expect(changes[0]?.createdAt.toISOString()).toBe('2024-01-10T09:00:00.000Z')
    expect(changes[1]).toMatchObject({
      actorId: users.alice,
      before: { name: 'To Do' },
      after: { name: 'In Progress' },
    })
    const inProgress = await h.prisma.issueStatus.findFirstOrThrow({
      where: { projectId: (await orc()).id, name: 'En cours' },
    })
    expect((changes[1]?.after as { id: string }).id).toBe(inProgress.id)
    expect(changes[2]).toMatchObject({
      actorId: users.alice,
      before: null,
      after: { id: users.bob, name: 'Bob Stone' },
    })
    expect(changes[3]).toMatchObject({ before: 'medium', after: 'medium' })
    expect(changes[5]).toMatchObject({ before: ['pommes'], after: ['pommes', 'urgent'] })
    expect(changes[6]).toMatchObject({ before: null, after: '2024-03-15' })
    expect(changes[9]).toMatchObject({ after: { name: 'ORC-1' } })
    expect((changes[9]?.after as { id: string }).id).toBe((await issue(2)).parentId)
    expect(changes.map((row) => row.createdAt.getTime())).toEqual(
      [...changes.map((row) => row.createdAt.getTime())].sort((a, b) => a - b),
    )
  })

  it('traduit le journal de Jira en événements natifs : description, parent, pièce jointe, lien', async () => {
    const changes = (await issue(2)).changes
    const of = (field: string) => changes.filter((row) => row.field === field)
    const description = of('description')[0]

    expect(text(description?.before)).toBe('Ancien texte\nsuite')
    expect(text(description?.after)).toBe('Nouveau texte')
    expect(parseDocument(description?.before).ok).toBe(true)
    const parents = of('parent')
    expect(parents[1]).toMatchObject({
      before: { name: 'ORC-1' },
      after: { id: null, name: 'OUT-5' },
    })
    expect((parents[1]?.before as { id: string }).id).toBe((await issue(2)).parentId)
    expect(of('attachment').map((row) => [row.before, row.after])).toEqual([
      [null, { id: null, name: 'diagram.png' }],
      [{ id: null, name: 'gone.txt' }, null],
    ])
    expect(of('link').map((row) => row.after)).toEqual([
      { id: null, name: 'ORC-3', relation: 'blocks' },
    ])
    const names = (
      await h.prisma.issueChange.findMany({
        where: { issue: { project: { key: 'ORC' } } },
        select: { field: true },
      })
    ).map((row) => row.field)
    for (const dropped of [
      'jira:resolution',
      'jira:Resolution',
      'jira:Comment',
      'jira:Classement',
      'jira:Rank',
      'jira:Epic Color',
      'jira:Development',
    ]) {
      expect(names).not.toContain(dropped)
    }
  })

  it("crée les liens (Blocks, Relates, Duplicate, autre type en relates) et laisse celui qui sort de l'import", async () => {
    const links = await h.prisma.issueLink.findMany({
      include: { source: true, target: true },
      orderBy: { createdAt: 'asc' },
    })
    const shape = links
      .map((link) => `${link.type}:${link.source.number}>${link.target.number}`)
      .sort()

    expect(shape).toEqual(['blocks:2>3', 'blocks:7>1', 'duplicates:3>7', 'relates:7>2'].sort())
    expect(output).toContain('1 left for later')
    expect(output).toContain('link type "Cloners" imported as relates: 2')
  })

  it('range les pièces jointes par le stockage : type reconnu, trop grosses ignorées et comptées', async () => {
    const [attachment, ...others] = (await issue(2)).attachments

    expect(others).toEqual([])
    expect(attachment).toMatchObject({
      fileName: 'diagram.png',
      contentType: 'image/png',
      uploaderId: users.alice,
    })
    expect(attachment?.size).toBe(19)
    expect(
      await readFile(
        join(
          TEST_ATTACHMENTS_PATH,
          (attachment?.storageKey ?? '').slice(0, 2),
          attachment?.storageKey ?? '',
        ),
      ),
    ).toHaveLength(19)
    expect(await storedFiles()).toHaveLength(1)
    expect(output).toContain('attachments over the size limit, skipped: 2')
    expect(output).toContain('1 attachments')
  })

  it('tient le texte recherchable à jour pour les tickets et les commentaires importés', async () => {
    const rows = await h.prisma.$queryRaw<
      { number: number; title: string; comments: string; description: string }[]
    >`
      SELECT i.number, s.title, s.comments, s.description FROM issue_search s JOIN issue i ON i.id = s.issue_id
      JOIN project p ON p.id = i.project_id WHERE p.key = 'ORC' ORDER BY i.number`

    expect(rows.map((row) => row.number)).toEqual([1, 2, 3, 5, 7])
    expect(rows[1]?.title).toBe('Préparer les pommes')
    expect(rows[1]?.comments).toContain('poires')
    expect(rows[1]?.description).toContain('Trier')
    expect(rows[2]?.comments).toContain('zeppelin')
    expect(
      await h.prisma
        .$queryRaw`SELECT 1 FROM issue_search s JOIN issue i ON i.id = s.issue_id JOIN project p ON p.id = i.project_id WHERE p.key = 'ORC' AND s.tsv @@ plainto_tsquery('jalon_french', 'zeppelin')`,
    ).toHaveLength(1)
  })

  it("range le backlog dans l'ordre du rang de Jira, les tickets sans rang à la fin par numéro", async () => {
    const project = await orc()
    const rows = await h.prisma.issue.findMany({
      where: { projectId: project.id },
      orderBy: { rank: 'asc' },
    })

    expect(rows.map((row) => row.number)).toEqual([7, 2, 3, 1, 5])
    expect(rows.every((row) => row.rank !== '')).toBe(true)
    expect(new Set(rows.map((row) => row.rank)).size).toBe(5)
  })

  it("reprend « Terminé(e) » dans le statut Terminé et laisse de côté les champs et l'historique internes", async () => {
    const bee = await h.prisma.project.findUniqueOrThrow({ where: { key: 'BEE' } })
    const done = await h.prisma.issue.findFirstOrThrow({
      where: { projectId: bee.id, number: 2 },
      include: { status: true },
    })

    expect(done.status.name).toBe('Terminé')
    expect(await h.prisma.issueStatus.count({ where: { projectId: bee.id } })).toBe(4)
    expect(text((await issue(2)).description)).not.toContain('branches')
    expect(text((await issue(2)).description)).not.toContain('purple')
    const rows = await h.prisma.issueChange.findMany({
      where: { issue: { project: { key: 'ORC' } } },
      select: { field: true },
    })
    expect(
      rows
        .map((row) => row.field)
        .filter((field) => field.startsWith('jira:'))
        .sort(),
    ).toEqual(['jira:Checklist', 'jira:Fix Version', 'jira:Team'])
  })

  it('inscrit chaque entité importée dans les références externes', async () => {
    const kinds = await h.prisma.externalRef.groupBy({
      by: ['kind'],
      where: { source: h.source },
      _count: true,
    })

    expect(Object.fromEntries(kinds.map((row) => [row.kind, row._count]))).toEqual({
      project: 2,
      issue: 7,
      comment: 4,
      attachment: 1,
      link: 4,
    })
  })

  it('rapporte les comptes sans nommer de ticket, de personne par adresse ni le jeton', () => {
    expect(output).toContain('Status: imported')
    expect(output).toContain('Written: 5 tickets, 4 comments, 1 attachments, 3 links')
    for (const secret of [
      'Ticket inventé',
      'Lancement du verger',
      'pommes',
      'zeppelin',
      'example.com',
      'fake-token',
    ]) {
      expect(output).not.toContain(secret)
    }
  })
})
