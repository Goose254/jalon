import { describe, expect, it } from 'vitest'

import { cssVariablesResolver, theme } from '@/theme/theme'
import {
  BRAND_COLOR_NAME,
  BRAND_PALETTE,
  DARK_COLORS,
  FONT_FAMILY,
  HEADING_FONT_FAMILY,
  LIGHT_COLORS,
  SIGNAL_COLOR_NAME,
  SIGNAL_PALETTE,
} from '@/theme/themeTokens'

describe('theme', () => {
  it('définit la palette marine comme couleur primaire et ajoute le vermillon', () => {
    expect(theme.primaryColor).toBe(BRAND_COLOR_NAME)
    expect(theme.colors?.[BRAND_COLOR_NAME]).toBe(BRAND_PALETTE)
    expect(theme.colors?.[SIGNAL_COLOR_NAME]).toBe(SIGNAL_PALETTE)
    expect(theme.primaryShade).toEqual({ light: 8, dark: 2 })
  })

  it("applique Inter à l'interface et Bricolage Grotesque aux titres", () => {
    expect(theme.fontFamily).toBe(FONT_FAMILY)
    expect(theme.headings?.fontFamily).toBe(HEADING_FONT_FAMILY)
    expect(FONT_FAMILY.startsWith('"Inter Variable"')).toBe(true)
    expect(HEADING_FONT_FAMILY.startsWith('"Bricolage Grotesque Variable"')).toBe(true)
  })

  it("respecte la préférence de mouvement et supprime l'anneau de focus de Mantine", () => {
    expect(theme.respectReducedMotion).toBe(true)
    expect(theme.focusRing).toBe('never')
  })

  it('pose les variables de chaque thème et aligne celles de Mantine', () => {
    const resolved = cssVariablesResolver(theme as never) as unknown as {
      variables: Record<string, string>
      light: Record<string, string>
      dark: Record<string, string>
    }

    expect(resolved.light['--jl-bg']).toBe(LIGHT_COLORS.bg)
    expect(resolved.dark['--jl-bg']).toBe(DARK_COLORS.bg)
    expect(resolved.light['--mantine-color-body']).toBe(LIGHT_COLORS.bg)
    expect(resolved.dark['--mantine-color-body']).toBe(DARK_COLORS.bg)
    expect(resolved.variables['--jl-dur']).toBe('220ms')
  })
})
