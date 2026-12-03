import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { storedFiles } from '../support/content.js'
import { FAKE_TOKEN } from '../support/fake-jira/fake-jira.js'
import { createJalonUsers, startHarness, STANDARD_MAPPING } from '../support/jira-import.js'
import type { ImportHarness } from '../support/jira-import.js'

describe('import Jira : rapport à blanc', () => {
  let h: ImportHarness
  let output: string
  let before: Record<string, number>
  let after: Record<string, number>

  const counts = async (): Promise<Record<string, number>> => ({
    projects: await h.prisma.project.count({ where: { key: { in: ['ORC', 'BEE'] } } }),
    issues: await h.prisma.issue.count({ where: { project: { key: { in: ['ORC', 'BEE'] } } } }),
    refs: await h.prisma.externalRef.count({ where: { source: h.source } }),
    comments: await h.prisma.issueComment.count(),
    attachments: await h.prisma.issueAttachment.count(),
    links: await h.prisma.issueLink.count(),
    labels: await h.prisma.label.count(),
    types: await h.prisma.issueType.count(),
    statuses: await h.prisma.issueStatus.count(),
    fields: await h.prisma.customField.count(),
    changes: await h.prisma.issueChange.count(),
    files: (await storedFiles()).length,
  })

  beforeAll(async () => {
    h = await startHarness()
    await h.reset()
    await createJalonUsers(h.prisma)
    before = await counts()
    const result = await h.run({}, STANDARD_MAPPING)
    expect(result.code).toBe(0)
    output = result.lines.join('\n')
    after = await counts()
  })

  afterAll(async () => {
    await h.close()
  })

  it("n'écrit rien : ni base, ni pièce jointe, ni référence", () => {
    expect(after).toEqual(before)
  })

  it('ne fait que des lectures authentifiées auprès de Jira, la pagination et le 429 compris', () => {
    expect(h.fake.requests.length).toBeGreaterThan(20)
    expect(h.fake.requests.every((request) => request.method === 'GET' && request.authorized)).toBe(
      true,
    )
    const comments = h.fake.requests.filter(
      (request) => request.path === '/rest/api/3/issue/ORC-2/comment',
    )
    expect(comments).toHaveLength(3)
    expect(
      h.fake.requests.filter((request) => request.path === '/rest/api/3/search/jql').length,
    ).toBeGreaterThanOrEqual(4)
    expect(
      h.fake.requests.some((request) => request.path.startsWith('/secure/attachment-file')),
    ).toBe(false)
  })

  it('compte les tickets, commentaires, pièces jointes, liens, epics et entrées d historique', () => {
    expect(output).toContain('Jira import: dry run, nothing is written')
    expect(output).toContain('Tickets: 5 to import, 0 already imported, 1 used as parents')
    expect(output).toContain('Comments: 4')
    expect(output).toContain('Attachments: 2 (')
    expect(output).toContain('1 skipped')
    expect(output).toContain('Links: 4, 1 to tickets outside the selected projects')
    expect(output).toContain('History entries: 22')
  })

  it('dit comment chaque type, statut et priorité sera apparié', () => {
    expect(output).toContain('Task -> Tâche (existing, by alias, 2 tickets)')
    expect(output).toContain('Sub-task -> Sous-tâche (existing, by alias, 1 tickets)')
    expect(output).toContain('Epic -> Epic (existing, by exact name, 1 tickets)')
    expect(output).toContain('Done -> Terminé (existing, by alias, 1 tickets)')
    expect(output).toContain('Terminé(e) -> Terminé (existing, by normalised name, 1 tickets)')
    expect(output).toContain('Blocked -> Blocked (created, in_progress, 1 tickets)')
    expect(output).toContain('Blocker -> medium (1 tickets)')
    expect(output).toContain('priority "Blocker" imported as medium: 1')
  })

  it('liste les champs personnalisés trouvés, le genre obtenu ou la raison du refus', () => {
    expect(output).toContain('Story point estimate: number (2 tickets)')
    expect(output).toContain('Severity: select (1 tickets)')
    expect(output).toContain('Components tags: multi_select (1 tickets)')
    expect(output).toContain('Release date: date (1 tickets)')
    expect(output).toContain('Notes: long_text (1 tickets)')
    expect(output).toContain('Owner team: text (1 tickets)')
    expect(output).toContain('Reviewer: skipped, kind "userpicker" has no equivalent')
    expect(output).toContain('Classement: used to order the backlog (4 tickets)')
    expect(output).toContain('Development: skipped, Jira internal (1 tickets)')
    expect(output).toContain('Issue color: skipped, Jira internal (1 tickets)')
    expect(output).not.toContain('Development: skipped, kind')
    expect(output).not.toContain('Never used')
    expect(output).not.toContain('Epic Link')
  })

  it('liste les comptes vus avec leur état, les nœuds de texte riche sans équivalent, les constats', () => {
    expect(output).toContain('Alice Martin: mapped')
    expect(output).toContain('Automation Bot (app): not in the mapping file')
    expect(output).toContain('Bob Stone: mapped')
    expect(output).toContain(
      'History kept as jira:<field> rows, by Jira field:\n  Checklist: 1\n  Fix Version: 1\n  Team: 1',
    )
    expect(output).toContain(
      'History entries dropped, by Jira field:\n  Classement: 1\n  Comment: 1\n  Development: 1\n  Epic Color: 1\n  Rank: 1\n  resolution: 1',
    )
    expect(output).toContain('Carol Unmapped: not in the mapping file')
    expect(output).toContain('Dan Left Empty: left empty')
    expect(output).toContain('layoutSection: 1')
    expect(output).toContain('decisionList: 1')
    expect(output).toContain('placeholder: 1')
    expect(output).toContain('empty comments, skipped: 1')
    expect(output).toContain(
      'comments restricted to a role or group in Jira, imported visible to all members: 1',
    )
    expect(output).not.toContain('parent links dropped')
  })

  it('ne montre ni titre, ni contenu, ni adresse, ni le jeton', () => {
    for (const secret of [
      'Ticket inventé',
      'Lancement du verger',
      'pommes',
      'poires',
      'zeppelin',
      'example.com',
      FAKE_TOKEN,
      'Trier',
    ]) {
      expect(output).not.toContain(secret)
    }
  })

  it('écrit un modèle de correspondance qui liste les comptes dans l ordre du rapport', async () => {
    const { readFile } = await import('node:fs/promises')
    const path = `${h.dir}/template.json`
    const result = await h.run({ mappingTemplatePath: path })

    expect(result.lines.join('\n')).toContain('Alice Martin: not in the mapping file')
    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({
      'acc-alice': null,
      'acc-bob': null,
      'acc-bot': null,
      'acc-carol': null,
      'acc-dan': null,
    })
  })

  it("refuse un fichier de correspondance qui vise une adresse sans compte, avant d'écrire", async () => {
    const attempt = h.run({ apply: true }, { 'acc-alice': 'personne@jira-import.example.com' })

    await expect(attempt).rejects.toThrow(/acc-alice/)
    await expect(attempt).rejects.not.toThrow(/personne@/)
    expect(await counts()).toEqual(before)
  })
})
