import { describe, expect, it } from 'vitest'

import type { ImportEntry } from '@/pages/spaces/import/import.types'
import {
  IMPORT_MAX_FILES,
  baseName,
  capEntries,
  readImportFile,
  titleOf,
} from '@/pages/spaces/import/markdownImport.utils'

const file = (name: string, content: BlobPart): File => new File([content], name)

describe("titres de l'import Markdown", () => {
  it('retire l extension du nom de fichier', () => {
    expect(baseName('guide.de.départ.md')).toBe('guide.de.départ')
    expect(baseName('.cache')).toBe('.cache')
  })

  it('prend le titre de l en-tête, puis le titre de niveau 1, puis le nom du fichier', () => {
    expect(titleOf('---\ntitle: Réunion\n---\n# Autre\n', 'notes.md')).toBe('Réunion')
    expect(titleOf('# Installation\n\nTexte', 'notes.md')).toBe('Installation')
    expect(titleOf('Texte\n\n# Plus loin', 'notes-du-jour.md')).toBe('notes-du-jour')
    expect(titleOf(`# ${'x'.repeat(250)}`, 'a.md')).toHaveLength(200)
  })
})

describe("lecture d'un fichier à importer", () => {
  it('accepte un fichier texte et garde son contenu tel quel', async () => {
    const entry = await readImportFile('k', file('guide.markdown', '# Guide\n\nTexte'))

    expect(entry).toMatchObject({
      key: 'k',
      fileName: 'guide.markdown',
      title: 'Guide',
      markdown: '# Guide\n\nTexte',
      refusal: null,
      status: 'waiting',
    })
  })

  it('refuse une autre extension, un fichier vide, binaire ou trop gros', async () => {
    expect((await readImportFile('a', file('schema.png', 'x'))).refusal).toBe('type')
    expect((await readImportFile('b', file('vide.md', ' \n\n'))).refusal).toBe('empty')
    expect(
      (await readImportFile('c', file('bin.md', new Uint8Array([0xff, 0xfe, 0x00])))).refusal,
    ).toBe('binary')
    expect((await readImportFile('d', file('nul.txt', 'a\u0000b'))).refusal).toBe('binary')
    expect((await readImportFile('e', file('gros.md', 'x'.repeat(200 * 1024)))).refusal).toBe(
      'tooLarge',
    )
    // Les fins de ligne doublent de taille une fois encodées dans la requête.
    expect((await readImportFile('f', file('lignes.md', 'a\n'.repeat(40 * 1024)))).refusal).toBe(
      'tooLarge',
    )
  })

  it('refuse les fichiers acceptés au-delà du nombre maximal', async () => {
    const entries: ImportEntry[] = await Promise.all(
      Array.from({ length: IMPORT_MAX_FILES + 2 }, (_unused, index: number) =>
        readImportFile(`k${index}`, file(`f${index}.md`, 'texte')),
      ),
    )
    const refused: ImportEntry = await readImportFile('r', file('r.png', 'x'))

    const first = capEntries([], entries.slice(0, 5))
    const rest = capEntries(first, [refused, ...entries.slice(5)])

    expect(first.every((entry: ImportEntry): boolean => entry.refusal === null)).toBe(true)
    expect(rest.map((entry: ImportEntry) => entry.refusal)).toEqual([
      'type',
      ...Array(IMPORT_MAX_FILES - 5).fill(null),
      'tooMany',
      'tooMany',
    ])
  })
})
