import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { BREAKPOINTS, DRAWER_QUERY, NARROW_MAX } from '@/theme/breakpoints'

const SRC: string = resolve(import.meta.dirname, '../../src')

/** Toutes les feuilles de style de `src/`, avec leur chemin. */
const styleSheets = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path: string = join(directory, entry.name)
    if (entry.isDirectory()) {
      return styleSheets(path)
    }

    return entry.name.endsWith('.css') ? [path] : []
  })

describe('points de rupture', () => {
  it('les requêtes de largeur des feuilles de style ne prennent que les valeurs partagées', () => {
    const strays: string[] = styleSheets(SRC).flatMap((file: string): string[] =>
      Array.from(readFileSync(file, 'utf8').matchAll(/\(width\s*[<>]=?\s*([\d.]+\w+)\)/g))
        .map((match: RegExpMatchArray): string => match[1] ?? '')
        .filter((value: string): boolean => !BREAKPOINTS.includes(value))
        .map((value: string): string => `${file.slice(SRC.length)} : ${value}`),
    )

    expect(strays).toEqual([])
  })

  it('le tiroir de la coque suit la même requête en CSS et en script', () => {
    const shell: string = readFileSync(
      join(SRC, 'components/ui/organisms/layouts/shell/Shell.module.css'),
      'utf8',
    )

    expect(DRAWER_QUERY).toContain(`(max-width: ${NARROW_MAX})`)
    expect(shell).toContain('@media (width <= 56rem), (pointer: coarse) and (width <= 72rem)')
  })
})
