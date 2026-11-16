import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const read = (file: string): string =>
  readFileSync(resolve(import.meta.dirname, '../../src/theme', file), 'utf8')

describe('motion.css', () => {
  const motion: string = read('motion.css')

  it('ne boucle jamais', () => {
    expect(motion).not.toMatch(/infinite/)
  })

  it('supprime animations et transitions sous prefers-reduced-motion', () => {
    const block: string = motion.slice(motion.indexOf('@media (prefers-reduced-motion: reduce)'))

    expect(block).toMatch(/animation: none !important/)
    expect(block).toMatch(/transition: none !important/)
  })

  it.each(['rise', 'fade', 'slide-in', 'pop', 'plant', 'fill-y', 'draw', 'drop-in'])(
    "définit l'image clé jl-%s",
    (name: string): void => {
      expect(motion).toContain(`@keyframes jl-${name}`)
    },
  )

  it('lit durées et courbe dans les variables du thème', () => {
    expect(motion).toContain('var(--jl-ease)')
    expect(motion).not.toMatch(/cubic-bezier/)
  })
})

describe('fonts.css', () => {
  const fonts: string = read('fonts.css')

  it('ne charge que les sous-ensembles latin et latin étendu, depuis les paquets locaux', () => {
    const urls: string[] = Array.from(fonts.matchAll(/url\('([^']+)'\)/g)).map(
      (match: RegExpMatchArray): string => match[1] ?? '',
    )

    expect(urls).toHaveLength(4)
    urls.forEach((url: string): void => {
      expect(url).toMatch(
        /^@fontsource-variable\/(inter|bricolage-grotesque)\/files\/.*-(latin|latin-ext)-wght-normal\.woff2$/,
      )
    })
  })

  it('ne référence aucun hôte externe', () => {
    expect(fonts).not.toMatch(/https?:/)
  })
})
