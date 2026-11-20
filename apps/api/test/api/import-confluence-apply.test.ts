import { readdir } from 'node:fs/promises'

import { parsePageDocument, toPlainText } from '@jalon/editor'
import type { PageDocument } from '@jalon/editor'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
  PROJECT_KEY,
  STANDALONE_KEY,
  STANDARD_MAPPING,
  startConfluenceHarness,
} from '../support/confluence-import.js'
import type { ConfluenceHarness } from '../support/confluence-import.js'
import { TEST_ATTACHMENTS_PATH } from '../support/test-env.js'

type Seeded = Awaited<ReturnType<ConfluenceHarness['seed']>>

describe('import Confluence : écriture', () => {
  let h: ConfluenceHarness
  let seeded: Seeded
  let output: string

  const pageOf = async (confluenceId: string) => {
    const ref = await h.prisma.externalRef.findUniqueOrThrow({
      where: {
        source_kind_externalId: { source: h.source, kind: 'page', externalId: confluenceId },
      },
    })

    return h.prisma.page.findUniqueOrThrow({
      where: { id: ref.entityId },
      include: { attachments: true, imported: true },
    })
  }
  const doc = (page: { contentJson: unknown }): PageDocument => {
    const parsed = parsePageDocument(page.contentJson)
    expect(parsed.ok).toBe(true)

    return (parsed as { document: PageDocument }).document
  }
  const text = (page: { contentJson: unknown }): string => toPlainText(doc(page))

  beforeAll(async () => {
    h = await startConfluenceHarness()
    await h.reset()
    seeded = await h.seed()
    const result = await h.run({ apply: true }, STANDARD_MAPPING)
    expect(result.code).toBe(0)
    output = result.lines.join('\n')
  })

  afterAll(async () => {
    await h.close()
  })

  it('crée l espace autonome sans aucun membre ni accord, et range les pages du projet dans sa base de connaissances', async () => {
    const wiki = await h.prisma.space.findUniqueOrThrow({ where: { key: STANDALONE_KEY } })
    const knowledgeBase = await h.prisma.space.findFirstOrThrow({
      where: { projectId: seeded.projectId },
    })

    expect(wiki).toMatchObject({
      name: 'Documentation inventée',
      projectId: null,
      createdById: null,
    })
    expect(await h.prisma.roleBinding.count({ where: { scopeId: wiki.id } })).toBe(0)
    expect(await h.prisma.page.count({ where: { spaceId: wiki.id } })).toBe(5)
    expect(await h.prisma.page.count({ where: { spaceId: knowledgeBase.id } })).toBe(2)
    expect(await h.prisma.space.count({ where: { key: { in: ['OLDS', 'ERIN'] } } })).toBe(0)
    expect(output).toContain('has no member')
  })

  it('garde l arbre, l ordre des sœurs de Confluence et les titres, parents avant enfants', async () => {
    const home = await pageOf('10')
    const archives = await pageOf('11')
    const guide = await pageOf('12')
    const orphan = await pageOf('15')
    const manual = await pageOf('16')
    const children = await h.prisma.page.findMany({
      where: { parentId: home.id },
      orderBy: { rank: 'asc' },
    })
    const roots = await h.prisma.page.findMany({
      where: { spaceId: home.spaceId, parentId: null },
      orderBy: { rank: 'asc' },
    })

    expect(children.map((page) => page.title)).toEqual(['Archives', 'Guide'])
    expect(archives.parentId).toBe(home.id)
    expect(guide.parentId).toBe(home.id)
    // La page sous un dossier passe à la racine, en dernier d après sa position.
    expect(roots.map((page) => page.title)).toEqual(['Accueil', 'Modifiée à la main', 'Orpheline'])
    expect(orphan.parentId).toBeNull()
    expect(manual.title).toBe('Modifiée à la main')
    expect(output).toContain(
      'pages and folders whose parent is not a page or folder that is read, placed at the root: 1',
    )
  })

  it('n importe ni la page restreinte, ni son sous-arbre, ni ne crée de restriction', async () => {
    const refs = await h.prisma.externalRef.findMany({
      where: { source: h.source, kind: 'page' },
      select: { externalId: true },
    })

    expect(refs.map((ref) => ref.externalId).sort()).toEqual([
      '10',
      '11',
      '12',
      '15',
      '16',
      '20',
      '21',
    ])
    expect(await h.prisma.pageRestriction.count()).toBe(0)
    expect(
      await h.prisma.page.count({
        where: { title: { in: ['Secret', 'Réservée', 'Sous le secret'] } },
      }),
    ).toBe(0)
  })

  it('garde l auteur relié, les dates et le dernier éditeur de la version courante', async () => {
    const home = await pageOf('10')
    const archives = await pageOf('11')
    const guide = await pageOf('12')

    expect(home.authorId).toBe(seeded.alice)
    expect(home.lastEditorId).toBe(seeded.bob)
    expect(home.createdAt.toISOString()).toBe('2024-01-05T07:00:00.000Z')
    expect(home.updatedAt.toISOString()).toBe('2024-03-01T10:00:00.000Z')
    expect(home.imported).toMatchObject({ sourceVersion: 3 })
    expect(archives.authorId).toBe(seeded.bob)
    expect(guide.updatedAt.toISOString()).toBe('2024-02-10T09:30:00.000Z')
    expect(guide.imported?.sourceVersion).toBe(2)
  })

  it('écrit le contenu par la co-édition : état Yjs, texte de recherche, aucune version sans demande', async () => {
    const home = await pageOf('10')
    const runbook = await pageOf('20')

    expect(await h.prisma.pageYdoc.count({ where: { pageId: home.id } })).toBe(1)
    expect(home.contentText).toContain("Bienvenue sur l'accueil.")
    expect(text(runbook)).toContain('Procédure en deux temps.')
    expect(
      await h.prisma.pageVersion.count({ where: { page: { id: { in: [home.id, runbook.id] } } } }),
    ).toBe(0)
    expect(await h.prisma.pageSearch.count({ where: { pageId: home.id } })).toBe(1)
  })

  it('ajoute les étiquettes en dernière ligne de texte', async () => {
    const home = await pageOf('10')

    expect(text(home).split('\n').at(-1)).toBe('Étiquettes : alpha, beta')
  })

  it('convertit le Guide : liens de page, image de la pièce jointe, lien externe, encadré, code, tableau, tâches, mentions, tickets', async () => {
    const guide = await pageOf('12')
    const home = await pageOf('10')
    const archives = await pageOf('11')
    const runbook = await pageOf('20')
    const json = JSON.stringify(doc(guide))
    const schema = guide.attachments.find((file) => file.fileName === 'schema.png')

    expect(json).toContain(`"pageId":"${home.id}"`)
    expect(json).toContain(`"pageId":"${archives.id}"`)
    expect(json).toContain(`"pageId":"${runbook.id}"`)
    expect(text(guide)).toContain('hors import')
    expect(json).not.toContain('/pages/999')
    expect(json).toContain(`"attachmentId":"${schema?.id}"`)
    expect(json).toContain('https://example.com/logo.png')
    expect(json).toContain('"kind":"info"')
    expect(json).toContain('"type":"codeBlock"')
    expect(json).toContain('"language":"js"')
    expect(json).toContain('"type":"table"')
    expect(json).toContain('"type":"taskList"')
    expect(json).toContain(`"userId":"${seeded.alice}"`)
    expect(text(guide)).toContain('Carol Unmapped')
    expect(json).toContain('"key":"ORC-1"')
    expect(json).not.toContain('"key":"QQQ-9"')
    expect(text(guide)).toContain('QQQ-9')
    expect(text(guide)).toContain('texte du graphique')
    expect(
      await h.prisma.contentReference.count({ where: { sourceId: guide.id } }),
    ).toBeGreaterThanOrEqual(4)
  })

  it('range les pièces jointes avec taille, type reconnu et empreinte, saute celles de trop et celles qui ont disparu', async () => {
    const guide = await pageOf('12')
    const files = [...guide.attachments].sort((a, b) => a.fileName.localeCompare(b.fileName))
    const runbook = await pageOf('20')
    const stored = await readdir(TEST_ATTACHMENTS_PATH, { recursive: true })

    expect(files.map((file) => file.fileName)).toEqual(['notes.txt', 'schema.png'])
    expect(files[1]).toMatchObject({ contentType: 'image/png', uploaderId: seeded.alice })
    expect(files[0]).toMatchObject({
      contentType: 'application/octet-stream',
      uploaderId: null,
      size: 12,
    })
    expect(files[1]?.createdAt.toISOString()).toBe('2024-02-01T08:00:00.000Z')
    expect(runbook.attachments.map((file) => file.fileName)).toEqual(['courbe.svg'])
    expect(runbook.attachments[0]?.contentType).toBe('application/octet-stream')
    expect(stored.length).toBeGreaterThanOrEqual(3)
    expect(output).toContain('attachments over the size limit, skipped: 1')
    expect(output).toContain('attachments that Confluence no longer serves, skipped: 1')
  })

  it('reprend après une limite de débit du site (429) sans rien perdre', () => {
    const reads = h.fake.requests.filter((request) => request.path === '/wiki/api/v2/pages/16')

    expect(reads.length).toBeGreaterThanOrEqual(2)
  })

  it('inscrit une référence externe pour chaque espace, page et pièce jointe importés', async () => {
    const count = (kind: string) =>
      h.prisma.externalRef.count({ where: { source: h.source, kind } })

    expect(await count('space')).toBe(2)
    expect(await count('page')).toBe(7)
    expect(await count('page-attachment')).toBe(3)
    expect(output).toMatch(
      /Written: space created, 5 pages created, 0 updated, 2 attachments, 0 versions/,
    )
    expect(PROJECT_KEY).toBe('ORC')
  })
})
