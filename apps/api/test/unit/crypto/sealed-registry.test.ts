import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { SEALED_PLACES, TRANSIENT_SEALED_USES } from '../../../src/crypto/sealed-registry.js'

const SRC = fileURLToPath(new URL('../../../src', import.meta.url))
const SCHEMA = fileURLToPath(new URL('../../../prisma/schema.prisma', import.meta.url))

/** Le code générique de chiffrement et de rotation : il appelle `seal` sur des valeurs qu'on lui passe. */
const GENERIC_DIRS = ['crypto', 'secrets']

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      return entry.name === 'generated' ? [] : sourceFiles(path)
    }

    return entry.name.endsWith('.ts') ? [path] : []
  })

/** Colonnes dont le nom dit qu'elles portent un secret chiffré : `*_sealed`, `*_encrypted` ou `sealed`. */
const sealedColumnsOfSchema = (): string[] => {
  const columns: string[] = []
  let table = ''
  const fields: string[] = []
  for (const line of readFileSync(SCHEMA, 'utf8').split('\n')) {
    if (line.startsWith('model ')) {
      fields.length = 0
    }
    const column = /@map\("([a-z_]+)"\)/.exec(line)?.[1] ?? /^\s+(sealed)\s/.exec(line)?.[1]
    if (column !== undefined && /(^sealed$|_sealed$|_encrypted$)/.test(column)) {
      fields.push(column)
    }
    const mapped = /^\s*@@map\("([a-z_]+)"\)/.exec(line)?.[1]
    if (mapped !== undefined) {
      table = mapped
      columns.push(...fields.map((field) => `${table}.${field}`))
    }
  }

  return columns.sort()
}

describe('registre des valeurs chiffrées', () => {
  it('contient chaque colonne chiffrée du schéma, et seulement elles', () => {
    const registered = SEALED_PLACES.map((place) => `${place.table}.${place.column}`).sort()

    expect(sealedColumnsOfSchema()).toEqual(registered)
  })

  it('désigne chaque fichier source qui appelle seal, et seulement eux', () => {
    const callers = sourceFiles(SRC)
      .filter((file) => !GENERIC_DIRS.some((dir) => file.startsWith(`${join(SRC, dir)}/`)))
      .filter((file) => /\.seal\(/.test(readFileSync(file, 'utf8')))
      .map((file) => relative(SRC, file))
      .sort()
    const declared = [
      ...SEALED_PLACES.flatMap((place) => place.sealedBy),
      ...TRANSIENT_SEALED_USES.flatMap((use) => use.sealedBy),
    ]

    expect([...new Set(declared)].sort()).toEqual(callers)
  })

  it('ne répète aucun identifiant ni emplacement', () => {
    const ids = [
      ...SEALED_PLACES.map((place) => place.id),
      ...TRANSIENT_SEALED_USES.map((use) => use.id),
    ]
    const spots = SEALED_PLACES.map((place) => `${place.table}.${place.column}`)

    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(spots).size).toBe(spots.length)
  })
})
