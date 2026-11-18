import { parsePageDocument, toPlainText } from '@jalon/editor'
import type { PageDocument } from '@jalon/editor'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { PageContentWriter } from '../../src/collab/page-content-writer.js'
import { STANDARD_MAPPING, startConfluenceHarness } from '../support/confluence-import.js'
import type { ConfluenceHarness } from '../support/confluence-import.js'
import { PNG } from '../support/fake-confluence/fake-confluence-data.js'

type Seeded = Awaited<ReturnType<ConfluenceHarness['seed']>>

describe('import Confluence : passages répétés', () => {
  let h: ConfluenceHarness
  let seeded: Seeded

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
  const text = (page: { contentJson: unknown }): string => {
    const parsed = parsePageDocument(page.contentJson)
    expect(parsed.ok).toBe(true)

    return toPlainText((parsed as { document: PageDocument }).document)
  }
  const confluencePage = (id: string) => {
    const page = h.fake.site.pages.find((entry) => entry.id === id)
    if (page === undefined) {
      throw new Error(`Page ${id} absente du faux site.`)
    }

    return page
  }
  const snapshot = async (): Promise<Record<string, string>> =>
    Object.fromEntries(
      (await h.prisma.page.findMany({ select: { id: true, updatedAt: true } })).map((page) => [
        page.id,
        page.updatedAt.toISOString(),
      ]),
    )

  beforeAll(async () => {
    h = await startConfluenceHarness()
  })

  beforeEach(async () => {
    await h.reset()
    seeded = await h.seed()
    expect((await h.run({ apply: true }, STANDARD_MAPPING)).code).toBe(0)
  })

  afterAll(async () => {
    await h.close()
  })

  it('un second passage ne duplique rien et n écrit rien', async () => {
    const before = await snapshot()
    const counts = {
      pages: await h.prisma.page.count(),
      files: await h.prisma.pageAttachment.count(),
      refs: await h.prisma.externalRef.count(),
    }
    const second = await h.run({ apply: true }, STANDARD_MAPPING)
    const output = second.lines.join('\n')

    expect(second.code).toBe(0)
    expect(output).toContain('Pages to create: 0, to update: 0, unchanged: 5')
    expect(output).toContain('0 pages created, 0 updated, 0 attachments')
    expect(await snapshot()).toEqual(before)
    expect({
      pages: await h.prisma.page.count(),
      files: await h.prisma.pageAttachment.count(),
      refs: await h.prisma.externalRef.count(),
    }).toEqual(counts)
  })

  it('met à jour la page dont la version est plus récente et elle seule, et importe la pièce jointe nouvelle une fois', async () => {
    const before = await snapshot()
    const guide = await pageOf('12')
    const source = confluencePage('12')
    source.versionNumber = 3
    source.versionCreatedAt = '2024-05-01T09:00:00.000Z'
    source.title = 'Guide renommé'
    source.body = '<p>Nouveau texte du guide.</p>'
    h.fake.site.attachments.push({
      id: 'att-6',
      pageId: '12',
      title: 'nouvelle.png',
      mediaType: 'image/png',
      size: PNG.length,
      createdAt: '2024-05-01T08:00:00.000Z',
      authorId: 'acc-bob',
    })
    h.fake.site.files['att-6'] = PNG

    const second = await h.run({ apply: true }, STANDARD_MAPPING)
    const after = await snapshot()
    const updated = await pageOf('12')

    expect(second.lines.join('\n')).toContain('Pages to create: 0, to update: 1, unchanged: 4')
    expect(updated.id).toBe(guide.id)
    expect(updated).toMatchObject({ title: 'Guide renommé' })
    expect(updated.imported?.sourceVersion).toBe(3)
    expect(updated.updatedAt.toISOString()).toBe('2024-05-01T09:00:00.000Z')
    expect(text(updated)).toBe('Nouveau texte du guide.')
    expect(updated.attachments.map((file) => file.fileName).sort()).toEqual([
      'notes.txt',
      'nouvelle.png',
      'schema.png',
    ])
    expect(Object.keys(after).filter((id) => after[id] !== before[id])).toEqual([guide.id])
    expect(await h.prisma.page.count({ where: { title: 'Guide' } })).toBe(0)

    const third = await h.run({ apply: true }, STANDARD_MAPPING)
    expect(third.lines.join('\n')).toContain('to update: 0, unchanged: 5')
    expect((await pageOf('12')).attachments).toHaveLength(3)
  })

  it('ne réécrit pas une page modifiée dans Jalon : elle est comptée et listée, et l option --overwrite-edited la remplace', async () => {
    const manual = await pageOf('16')
    await h.moduleRef.get(PageContentWriter).applyContent(
      manual.id,
      { userId: seeded.alice },
      {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Édité dans Jalon' }] }],
      },
    )
    const source = confluencePage('16')
    source.versionNumber = 2
    source.versionCreatedAt = '2024-06-01T09:00:00.000Z'
    source.body = '<p>Version Confluence plus récente.</p>'

    const left = await h.run({ apply: true }, STANDARD_MAPPING)
    const leftOutput = left.lines.join('\n')

    expect(left.code).toBe(0)
    expect(text(await pageOf('16'))).toBe('Édité dans Jalon')
    expect(leftOutput).toContain(
      'Pages edited in Jalon since the import, left alone (Confluence ids):',
    )
    expect(leftOutput).toMatch(/left alone \(Confluence ids\):\n\s+16\n/)
    expect(leftOutput).toContain('to update: 0')
    expect((await pageOf('16')).imported?.sourceVersion).toBe(1)

    const overwritten = await h.run({ apply: true, overwriteEdited: true }, STANDARD_MAPPING)

    expect(overwritten.lines.join('\n')).toContain('edited in Jalon since the import, overwritten')
    expect(text(await pageOf('16'))).toBe('Version Confluence plus récente.')
    expect((await pageOf('16')).imported?.sourceVersion).toBe(2)
    const again = await h.run({}, STANDARD_MAPPING)
    expect(again.lines.join('\n')).not.toContain('edited in Jalon')
  })

  it('reprend après un échec en cours de route, sans doublon', async () => {
    await h.reset()
    seeded = await h.seed()
    h.fake.site.failingFiles = ['att-1']
    const failed = await h.run({ apply: true }, STANDARD_MAPPING)
    const output = failed.lines.join('\n')

    expect(failed.code).toBe(1)
    expect(output).toMatch(/== Space DOCS[\s\S]*Status: failed/)
    expect(output).toContain('Failure: Confluence request failed (retries exhausted)')
    expect(output).toMatch(/== Space ORCH[\s\S]*Status: imported/)
    const created = await h.prisma.page.count()
    expect(created).toBeGreaterThan(2)
    expect((await pageOf('10')).imported).toBeNull()

    h.fake.site.failingFiles = []
    const resumed = await h.run({ apply: true }, STANDARD_MAPPING)

    expect(resumed.code).toBe(0)
    expect(await h.prisma.page.count()).toBe(7)
    expect((await pageOf('10')).imported?.sourceVersion).toBe(3)
    expect(text(await pageOf('10'))).toContain('Bienvenue')
    expect(seeded.alice).not.toBe('')
  })
})
