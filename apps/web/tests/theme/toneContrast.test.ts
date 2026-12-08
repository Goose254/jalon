import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { EPIC_COLORS, type EpicColor } from '@jalon/shared'
import { describe, expect, it } from 'vitest'

import { DARK_COLORS, LIGHT_COLORS } from '@/theme/themeTokens'
import type { SemanticColors } from '@/theme/types'

/** Les feuilles qui associent un nom de la palette à un couple de jetons. */
const FEEDBACK: string = readFileSync(
  resolve(import.meta.dirname, '../../src/components/ui/atoms/feedback/Feedback.module.css'),
  'utf8',
)

const toCamel = (name: string): string =>
  name.replace(/-([a-z])/g, (_match: string, letter: string): string => letter.toUpperCase())

/** Les jetons de texte et de fond que la pastille d'un epic emploie pour une couleur, lus dans sa feuille. */
const pairOf = (color: EpicColor): { text: string; background: string } => {
  const rule = new RegExp(
    `\\.badge\\[data-epic-color='${color}'\\]\\s*\\{\\s*color: var\\(--jl-([a-z-]+)\\);\\s*background: var\\(--jl-([a-z-]+)\\);`,
  ).exec(FEEDBACK)
  if (rule === null) {
    throw new Error(`Aucune règle pour ${color}`)
  }

  return { text: toCamel(rule[1] ?? ''), background: toCamel(rule[2] ?? '') }
}

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((start: number): number => {
    const channel: number = Number.parseInt(hex.slice(start, start + 2), 16) / 255

    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })

  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0)
}

const contrast = (a: string, b: string): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x: number, y: number): number => y - x)

  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)
}

const token = (colors: SemanticColors, name: string): string => {
  const value: unknown = (colors as Record<string, unknown>)[name]
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) {
    throw new Error(`Jeton inconnu ou non opaque : ${name}`)
  }

  return value
}

/** Les fonds sur lesquels une pastille de couleur, une barre ou un repère se posent : la page, le panneau, la carte. */
const SURFACES: readonly string[] = ['bg', 'surface', 'raised']

describe("contraste des pastilles d'epic", () => {
  for (const [theme, colors] of [
    ['clair', LIGHT_COLORS],
    ['sombre', DARK_COLORS],
  ] as const) {
    it.each([...EPIC_COLORS])(`thème ${theme} : %s atteint 4,5:1`, (color: EpicColor) => {
      const { text, background } = pairOf(color)

      expect(contrast(token(colors, text), token(colors, background))).toBeGreaterThanOrEqual(4.5)
    })

    // La pastille d'un sélecteur, la barre et le repère de la feuille de route prennent la couleur du texte.
    it.each([...EPIC_COLORS])(
      `thème ${theme} : la teinte pleine de %s atteint 3:1 sur chaque fond`,
      (color: EpicColor) => {
        const { text } = pairOf(color)

        SURFACES.forEach((surface: string): void => {
          expect(contrast(token(colors, text), token(colors, surface))).toBeGreaterThanOrEqual(3)
        })
      },
    )
  }
})
