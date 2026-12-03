import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const SRC: string = resolve(import.meta.dirname, '../../src')

/** Tous les modules CSS de `src/`, avec leur chemin. */
const modules = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path: string = join(directory, entry.name)
    if (entry.isDirectory()) {
      return modules(path)
    }

    return entry.name.endsWith('.module.css') ? [path] : []
  })

describe('animations des modules CSS', () => {
  it('une animation partagée se nomme par global(), sinon le module la renomme et elle ne joue jamais', () => {
    const strays: string[] = modules(SRC).flatMap((file: string): string[] =>
      readFileSync(file, 'utf8')
        .split('\n')
        .filter(
          (line: string): boolean =>
            /animation(-name)?\s*:/.test(line) && /(^|[\s:,])jl-[a-z-]+/.test(line),
        )
        .map((line: string): string => `${file.slice(SRC.length)} : ${line.trim()}`),
    )

    expect(strays).toEqual([])
  })

  it('une animation propre à un module y trouve ses images clés', () => {
    const orphans: string[] = modules(SRC).flatMap((file: string): string[] => {
      const css: string = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
      const defined: Set<string> = new Set(
        Array.from(css.matchAll(/@keyframes\s+([\w-]+)/g)).map(
          (match: RegExpMatchArray): string => match[1] ?? '',
        ),
      )

      return Array.from(css.matchAll(/animation(?:-name)?\s*:\s*([a-z][\w-]*)(?=[\s;])/g))
        .map((match: RegExpMatchArray): string => match[1] ?? '')
        .filter((name: string): boolean => !['none', 'inherit', 'unset', 'initial'].includes(name))
        .filter((name: string): boolean => !defined.has(name))
        .map((name: string): string => `${file.slice(SRC.length)} : ${name}`)
    })

    expect(orphans).toEqual([])
  })
})
