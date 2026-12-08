import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { EPIC_COLORS, PAGE_ICON_COLORS, type EpicColor } from '@jalon/shared'
import { describe, expect, it } from 'vitest'

import { DARK_COLORS, LIGHT_COLORS } from '@/theme/themeTokens'

const sheet = (path: string): string =>
  readFileSync(resolve(import.meta.dirname, '../../src', path), 'utf8')

const FEEDBACK: string = sheet('components/ui/atoms/feedback/Feedback.module.css')
const ROADMAP: string = sheet('pages/projects/roadmap/Roadmap.module.css')
const SWATCHES: string = sheet('components/ui/molecules/pickers/ToneSwatches.module.css')
const SWATCH_BUTTON: string = sheet('components/ui/molecules/pickers/ToneSwatchButton.module.css')

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Les variables `--jl-*` qu'emploie la règle d'un sélecteur, vides quand la règle manque. */
const variablesOf = (css: string, selector: string): string[] => {
  const body: string | undefined = new RegExp(`${escape(selector)}\\s*\\{([^}]*)\\}`).exec(css)?.[1]

  return [...(body ?? '').matchAll(/var\(--jl-([a-z-]+)\)/g)].map(
    (match: RegExpMatchArray): string => match[1] ?? '',
  )
}

const toCamel = (name: string): string =>
  name.replace(/-([a-z])/g, (_match: string, letter: string): string => letter.toUpperCase())

/** Chaque règle qui associe un nom de couleur d'epic à des jetons du thème. */
const rulesOf = (color: EpicColor): [string, string, string][] => [
  ['pastille', FEEDBACK, `.badge[data-epic-color='${color}']`],
  ['barre', ROADMAP, `.bar[data-epic-color='${color}']`],
  ['avancement', ROADMAP, `.bar[data-epic-color='${color}'] .barFill`],
  ['repère', ROADMAP, `.marker[data-epic-color='${color}']`],
  ['sélecteur', SWATCHES, `.swatch[data-tone='${color}']`],
  ['bouton', SWATCH_BUTTON, `.dot[data-tone='${color}']`],
]

describe("règles des couleurs d'epic", () => {
  it.each([...EPIC_COLORS])(
    '%s a sa règle dans chaque feuille, sur des jetons des deux thèmes',
    (color: EpicColor) => {
      rulesOf(color).forEach(([where, css, selector]: [string, string, string]): void => {
        const variables: string[] = variablesOf(css, selector)

        expect(variables, `${where} : ${selector}`).not.toHaveLength(0)
        variables.forEach((name: string): void => {
          expect(LIGHT_COLORS, name).toHaveProperty(toCamel(name))
          expect(DARK_COLORS, name).toHaveProperty(toCamel(name))
        })
      })
    },
  )

  it("les icônes de page gardent la palette commune, le début de celle d'un epic", () => {
    expect(EPIC_COLORS.slice(0, PAGE_ICON_COLORS.length)).toEqual([...PAGE_ICON_COLORS])
    expect(PAGE_ICON_COLORS).toHaveLength(6)
  })
})
