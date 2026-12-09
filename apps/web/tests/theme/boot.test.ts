// -- Imports bibliothèques --
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

// -- Imports internes --
import { COLOR_SCHEME_STORAGE_KEY } from '@/theme/colorScheme'
import { DARK_COLORS, LIGHT_COLORS } from '@/theme/themeTokens'

const read = (file: string): string => readFileSync(resolve(process.cwd(), file), 'utf8')

describe("écran d'avant chargement", (): void => {
  const css: string = read('public/boot.css')
  const colors: string[] = [...new Set(css.match(/#[0-9a-f]{6}\b/g) ?? [])].sort()

  it("n'emploie que les couleurs des jetons du thème", (): void => {
    const tokens: string[] = [
      LIGHT_COLORS.bg,
      LIGHT_COLORS.ink,
      LIGHT_COLORS.accent,
      DARK_COLORS.bg,
      DARK_COLORS.ink,
      DARK_COLORS.accent,
    ].sort()

    expect(colors).toEqual(tokens)
  })

  it('ne boucle pas et attend avant de montrer le piquet', (): void => {
    expect(css).not.toContain('infinite')
    expect(css).toMatch(/animation: jl-boot-in 1ms step-end 400ms backwards/)
  })

  it('lit le thème sous la clé que le gestionnaire de thème écrit', (): void => {
    expect(read('public/display-init.js')).toContain(`'${COLOR_SCHEME_STORAGE_KEY}'`)
  })

  it("pose le piquet dans la racine, que le montage de l'application remplace", (): void => {
    const html: string = read('index.html')

    expect(html).toMatch(/<div id="root">\s*<div\s+class="jl-boot"\s+aria-hidden="true"/)
    expect(html).toContain('href="/boot.css"')
  })
})
