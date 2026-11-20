import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { startConfluenceHarness } from '../support/confluence-import.js'
import type { ConfluenceHarness, MappingFile } from '../support/confluence-import.js'
import { ALICE, folder, page } from '../support/fake-confluence/fake-confluence-data.js'

const SPACE = '2001'
const KEY = 'FOLD'
const MAPPING: MappingFile = {
  people: { [ALICE]: null },
  spaces: { [KEY]: { key: KEY, name: 'Dossiers inventés' } },
}
const body = '<p>Texte inventé.</p>'

/**
 * Un espace avec des dossiers : Ressources (à la racine) contient Modèles, Vide et une page ; Modèles contient une
 * page ; Confidentiel (sous la page racine) est restreint et contient une page ; une page dépend d'un dossier que le
 * site ne rend pas.
 */
const seedSite = (h: ConfluenceHarness): void => {
  h.fake.site.spaces.push({
    id: SPACE,
    key: KEY,
    name: 'Espace des dossiers',
    type: 'global',
    status: 'current',
  })
  h.fake.site.folders.push(
    folder('200', SPACE, 'Ressources', null, 1),
    folder('201', SPACE, 'Modèles', '200', 0, { parentType: 'folder' }),
    folder('203', SPACE, 'Vide', '200', 2, { parentType: 'folder' }),
    folder('202', SPACE, 'Confidentiel', '100', 1, {
      restriction: { users: [ALICE], groups: [] },
    }),
  )
  h.fake.site.pages.push(
    page('100', SPACE, 'Racine', null, 0, body),
    page('101', SPACE, 'Sous le dossier', '200', 1, body, { parentType: 'folder' }),
    page('102', SPACE, 'Dans le sous-dossier', '201', 0, body, { parentType: 'folder' }),
    page('103', SPACE, 'Après le dossier', '100', 0, body),
    page('104', SPACE, 'Dans le dossier restreint', '202', 0, body, { parentType: 'folder' }),
    page('105', SPACE, 'Sans dossier lisible', '299', 3, body, { parentType: 'folder' }),
  )
}

describe('import Confluence : dossiers', () => {
  let h: ConfluenceHarness

  const refOf = async (kind: 'page' | 'folder', externalId: string) =>
    h.prisma.externalRef.findUnique({
      where: { source_kind_externalId: { source: h.source, kind, externalId } },
    })
  const jalon = async (kind: 'page' | 'folder', externalId: string) => {
    const ref = await refOf(kind, externalId)

    return ref === null ? null : h.prisma.page.findUniqueOrThrow({ where: { id: ref.entityId } })
  }
  const importFolders = (apply: boolean, includeRestricted = false) =>
    h.run({ apply, includeRestricted, spaces: [KEY] }, MAPPING)

  beforeAll(async () => {
    h = await startConfluenceHarness()
  })

  beforeEach(async () => {
    await h.prisma.space.deleteMany({ where: { key: KEY } })
    await h.reset()
    seedSite(h)
  })

  afterAll(async () => {
    await h.prisma.space.deleteMany({ where: { key: KEY } })
    await h.prisma.externalRef.deleteMany({ where: { source: h.source } })
    await h.close()
  })

  it('à blanc : compte les dossiers trouvés par le parent des pages et par les enfants des dossiers, sans rien écrire', async () => {
    const before = await h.prisma.page.count()
    const { code, lines } = await importFolders(false)
    const output = lines.join('\n')

    expect(code).toBe(0)
    expect(output).toMatch(/Pages: 6 read, 5 kept/)
    expect(output).toContain('Folders: 4 read, 3 kept, to create: 3, unchanged: 0')
    expect(output).toContain('Restricted folders: 1 (0 with every restricted person mapped')
    expect(output).toContain('folders skipped, restricted in Confluence: 1')
    expect(output).toContain(
      'folders that cannot be read or are not current, their pages placed at the root: 1',
    )
    expect(await h.prisma.page.count()).toBe(before)
    expect(h.fake.requests.every((request) => request.method === 'GET')).toBe(true)
  })

  it('crée de vrais dossiers, avec leur titre et leur place, et range les pages dessous', async () => {
    const { code, lines } = await importFolders(true)

    expect(code).toBe(0)
    expect(lines.join('\n')).toContain('0 versions, 3 folders created')
    const resources = await jalon('folder', '200')
    const models = await jalon('folder', '201')
    const empty = await jalon('folder', '203')
    expect(resources).toMatchObject({ kind: 'folder', title: 'Ressources', parentId: null })
    expect(models).toMatchObject({ kind: 'folder', title: 'Modèles', parentId: resources?.id })
    expect(empty).toMatchObject({ kind: 'folder', title: 'Vide', parentId: resources?.id })
    expect(await jalon('page', '101')).toMatchObject({ kind: 'page', parentId: resources?.id })
    expect(await jalon('page', '102')).toMatchObject({ parentId: models?.id })
    expect(await jalon('page', '103')).toMatchObject({ parentId: (await jalon('page', '100'))?.id })
    // Les sœurs gardent l'ordre de Confluence : Modèles (0), Sous le dossier (1), Vide (2).
    const children = await h.prisma.page.findMany({
      where: { parentId: resources?.id },
      orderBy: [{ rank: 'asc' }, { id: 'asc' }],
      select: { title: true },
    })
    expect(children.map((child) => child.title)).toEqual(['Modèles', 'Sous le dossier', 'Vide'])
    // Un dossier introuvable laisse sa page à la racine ; un dossier restreint s'écarte avec ses pages.
    expect(await jalon('page', '105')).toMatchObject({ parentId: null })
    expect(await refOf('folder', '202')).toBeNull()
    expect(await refOf('page', '104')).toBeNull()
  })

  it('un second passage ne duplique ni ne déplace ni ne renomme les dossiers', async () => {
    await importFolders(true)
    const resources = await jalon('folder', '200')
    const models = await jalon('folder', '201')
    const counts = { pages: await h.prisma.page.count(), refs: await h.prisma.externalRef.count() }
    // Confluence a changé : titre et place du dossier, parent du sous-dossier.
    const moved = h.fake.site.folders.find((entry) => entry.id === '200')
    const sub = h.fake.site.folders.find((entry) => entry.id === '201')
    if (moved === undefined || sub === undefined) {
      throw new Error('Dossier absent du faux site.')
    }
    moved.title = 'Ressources renommées'
    moved.position = 9
    sub.parentId = '203'

    const second = await importFolders(true)

    expect(second.lines.join('\n')).toContain('Folders: 4 read, 3 kept, to create: 0, unchanged: 3')
    expect(second.lines.join('\n')).toContain('0 versions, 0 folders created')
    expect(await h.prisma.page.count()).toBe(counts.pages)
    expect(await h.prisma.externalRef.count()).toBe(counts.refs)
    expect(await jalon('folder', '200')).toMatchObject({
      id: resources?.id,
      title: 'Ressources',
      parentId: null,
    })
    expect(await jalon('folder', '201')).toMatchObject({ id: models?.id, parentId: resources?.id })
  })

  it('un dossier restreint suit la règle des pages : écarté avec son sous-arbre, importé avec `--include-restricted`', async () => {
    const closed = await importFolders(false)
    expect(closed.lines.join('\n')).toContain(
      'Restricted folders: 1 (0 with every restricted person mapped, 1 not), not imported',
    )

    const open = await importFolders(true, true)

    expect(open.lines.join('\n')).toContain('Restricted folders imported (Confluence ids)')
    expect(await jalon('folder', '202')).toMatchObject({ kind: 'folder', title: 'Confidentiel' })
    const restricted = await jalon('folder', '202')
    expect(await jalon('page', '104')).toMatchObject({ parentId: restricted?.id })
    // Aucune restriction n'est créée : l'import n'applique pas celles de Confluence.
    expect(await h.prisma.pageRestriction.count({ where: { pageId: restricted?.id ?? '' } })).toBe(
      0,
    )
  })
})
