import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

import { parsePageDocument, toPlainText } from '@jalon/editor'
import type { PageDocument } from '@jalon/editor'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { readConfluenceMapping } from '../../src/import/confluence/confluence-mapping.js'
import { STANDARD_MAPPING, startConfluenceHarness } from '../support/confluence-import.js'
import type { ConfluenceHarness } from '../support/confluence-import.js'
import { DAN } from '../support/fake-confluence/fake-confluence-data.js'

describe('import Confluence : options', () => {
  let h: ConfluenceHarness
  let alice: string

  const pageOf = async (confluenceId: string) => {
    const ref = await h.prisma.externalRef.findUniqueOrThrow({
      where: {
        source_kind_externalId: { source: h.source, kind: 'page', externalId: confluenceId },
      },
    })

    return h.prisma.page.findUniqueOrThrow({ where: { id: ref.entityId } })
  }
  const text = (page: { contentJson: unknown }): string =>
    toPlainText((parsePageDocument(page.contentJson) as { document: PageDocument }).document)

  beforeAll(async () => {
    h = await startConfluenceHarness()
  })

  beforeEach(async () => {
    await h.reset()
    alice = (await h.seed()).alice
  })

  afterAll(async () => {
    await h.close()
  })

  it('garde les versions antérieures comme versions de Jalon, étiquetées de leur numéro et de leur date', async () => {
    const result = await h.run({ apply: true, versions: 5 }, STANDARD_MAPPING)
    const home = await pageOf('10')
    const versions = await h.prisma.pageVersion.findMany({
      where: { pageId: home.id },
      orderBy: { sequence: 'asc' },
    })

    expect(result.code).toBe(0)
    expect(versions.map((version) => version.label)).toEqual([
      'Confluence v1, 2024-01-05',
      'Confluence v2, 2024-02-01',
      'Confluence v3, 2024-03-01',
    ])
    expect(versions.map((version) => version.authorId)).toEqual([
      alice,
      expect.any(String),
      expect.any(String),
    ])
    expect(toPlainText((versions[0]?.contentJson ?? {}) as PageDocument)).toBe(
      'Première rédaction.',
    )
    expect(toPlainText((versions[1]?.contentJson ?? {}) as PageDocument)).toBe(
      'Deuxième rédaction.',
    )
    expect(text(home)).toContain('Bienvenue')
    expect(home.updatedAt.toISOString()).toBe('2024-03-01T10:00:00.000Z')
    expect(await h.prisma.pageVersion.count()).toBe(10)
    expect(result.lines.join('\n')).toMatch(/7 versions[\s\S]*3 versions/)
  })

  it('ne garde que les n plus récentes versions antérieures, et ne rajoute que les nouvelles au passage suivant', async () => {
    await h.run({ apply: true, versions: 1 }, STANDARD_MAPPING)
    const home = await pageOf('10')
    const labels = async (): Promise<(string | null)[]> =>
      (
        await h.prisma.pageVersion.findMany({
          where: { pageId: home.id },
          orderBy: { sequence: 'asc' },
        })
      ).map((version) => version.label)

    expect(await labels()).toEqual(['Confluence v2, 2024-02-01', 'Confluence v3, 2024-03-01'])

    const source = h.fake.site.pages.find((page) => page.id === '10')
    if (source === undefined) {
      throw new Error('Page absente du faux site.')
    }
    source.earlier[3] = {
      body: source.body,
      authorId: 'acc-bob',
      createdAt: source.versionCreatedAt,
    }
    source.versionNumber = 4
    source.versionCreatedAt = '2024-04-01T10:00:00.000Z'
    source.body = '<p>Quatrième état.</p>'
    await h.run({ apply: true, versions: 1 }, STANDARD_MAPPING)

    expect(await labels()).toEqual([
      'Confluence v2, 2024-02-01',
      'Confluence v3, 2024-03-01',
      'Confluence v4, 2024-04-01',
    ])
    expect(text(await pageOf('10'))).toContain('Quatrième état.')
  })

  it('importe les pages restreintes avec --include-restricted : listées par identifiant, sans aucune restriction créée', async () => {
    const result = await h.run({ apply: true, includeRestricted: true }, STANDARD_MAPPING)
    const output = result.lines.join('\n')
    const secret = await pageOf('13')
    const under = await pageOf('14')

    expect(result.code).toBe(0)
    expect(output).toContain(
      'Restricted pages: 2 (1 with every restricted person mapped, 1 not), imported, restrictions NOT applied',
    )
    expect(output).toMatch(/Restricted pages imported \(Confluence ids\):\n\s+13, 17\n/)
    expect(secret.title).toBe('Secret')
    expect(under.parentId).toBe(secret.id)
    expect(await h.prisma.pageRestriction.count()).toBe(0)
    expect(await h.prisma.page.count({ where: { viewRestrictors: { isEmpty: false } } })).toBe(0)
    expect(output).not.toContain('Réservée')
  })

  it('importe un espace archivé seulement avec --include-archived', async () => {
    await h.run({ apply: true }, STANDARD_MAPPING)
    expect(await h.prisma.space.count({ where: { key: 'OLDS' } })).toBe(0)

    const result = await h.run({ apply: true, includeArchived: true }, STANDARD_MAPPING)

    expect(result.code).toBe(0)
    const space = await h.prisma.space.findUniqueOrThrow({ where: { key: 'OLDS' } })
    expect(await h.prisma.page.findMany({ where: { spaceId: space.id } })).toHaveLength(1)
  })

  it('n importe jamais un espace personnel, quoi que dise le fichier, même demandé par sa clé', async () => {
    const result = await h.run(
      { apply: true, spaces: ['~acc-erin'], includeArchived: true },
      {
        ...STANDARD_MAPPING,
        spaces: { '~acc-erin': { project: 'ORC' } },
      },
    )

    expect(result.code).toBe(0)
    expect(result.lines.join('\n')).toContain('personal spaces (never imported): 1')
    expect(await h.prisma.page.count()).toBe(0)
    expect(await h.prisma.externalRef.count({ where: { source: h.source, kind: 'page' } })).toBe(0)
  })

  it('refuse une clé d espace demandée que le site ne connaît pas', async () => {
    await expect(h.run({ spaces: ['NOPE'] }, STANDARD_MAPPING)).rejects.toThrow(
      'Space not found: NOPE',
    )
  })

  it('laisse vide l auteur d un compte non relié, et garde deux pages de même titre', async () => {
    const site = h.fake.site
    const home = site.pages.find((page) => page.id === '10')
    if (home === undefined) {
      throw new Error('Page absente du faux site.')
    }
    home.authorId = DAN
    home.versionAuthorId = 'acc-carol'
    site.pages.push({
      ...home,
      id: '18',
      title: 'Archives',
      parentId: '16',
      position: 0,
      body: '<p>Doublon.</p>',
      labels: [],
      earlier: {},
      authorId: alice,
    })
    await h.run({ apply: true }, STANDARD_MAPPING)
    const page = await pageOf('10')

    expect(page.authorId).toBeNull()
    expect(page.lastEditorId).toBeNull()
    expect(await h.prisma.page.count({ where: { title: 'Archives' } })).toBe(2)
  })

  it('écrit un modèle de fichier de correspondance : personnes et espaces vus, sans espace personnel', async () => {
    const path = join(h.dir, 'template.json')
    const result = await h.run({ mappingTemplatePath: path }, STANDARD_MAPPING)
    const template = JSON.parse(await readFile(path, 'utf8')) as {
      people: Record<string, null>
      spaces: Record<string, null>
    }

    expect(result.lines.join('\n')).toContain('A mapping template was written')
    expect(Object.keys(template.spaces).sort()).toEqual(['DOCS', 'NOMAP', 'OLDS', 'ORCH', 'SKIP'])
    expect(Object.values(template.spaces).every((value) => value === null)).toBe(true)
    expect(Object.keys(template.people).sort()).toEqual(['acc-alice', 'acc-bob', 'acc-carol'])
    expect((await stat(path)).mode & 0o777).toBe(0o600)
    expect((await readConfluenceMapping(path)).spaces.size).toBe(5)
  })
})
