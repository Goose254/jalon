import { describe, expect, it } from 'vitest'

import {
  BRAND_PALETTE,
  DARK_COLORS,
  LIGHT_COLORS,
  MOTION,
  SIGNAL_PALETTE,
  SPACING_SCALE,
  toColorVariables,
  toRem,
  toSharedVariables,
} from '@/theme/themeTokens'
import type { SemanticColors } from '@/theme/types'

const hexToLuminance = (hex: string): number => {
  const channels: number[] = [1, 3, 5].map((start: number): number => {
    const value: number = parseInt(hex.slice(start, start + 2), 16) / 255

    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })

  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0)
}

const contrast = (first: string, second: string): number => {
  const [high, low] = [hexToLuminance(first), hexToLuminance(second)].sort(
    (a: number, b: number): number => b - a,
  ) as [number, number]

  return (high + 0.05) / (low + 0.05)
}

describe('palettes', () => {
  it('ont dix teintes chacune', () => {
    expect(BRAND_PALETTE).toHaveLength(10)
    expect(SIGNAL_PALETTE).toHaveLength(10)
  })

  it('prennent le marine en teinte 8 et le vermillon en teinte 5', () => {
    expect(BRAND_PALETTE[8]).toBe(LIGHT_COLORS.primary)
    expect(SIGNAL_PALETTE[5]).toBe(LIGHT_COLORS.accent)
  })
})

describe('rôles de couleur', () => {
  it('portent les mêmes rôles en clair et en sombre', () => {
    expect(Object.keys(DARK_COLORS).sort()).toEqual(Object.keys(LIGHT_COLORS).sort())
  })

  it.each([
    ['clair', LIGHT_COLORS],
    ['sombre', DARK_COLORS],
  ] as [string, SemanticColors][])(
    'respectent le contraste AA du texte en thème %s',
    (_theme, colors) => {
      expect(contrast(colors.text, colors.bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(colors.muted, colors.bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(colors.onPrimary, colors.primary)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(colors.link, colors.bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(colors.accentText, colors.bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(colors.okText, colors.okBg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(colors.warnText, colors.warnBg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(colors.dangerText, colors.dangerBg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(colors.infoText, colors.infoBg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(colors.neutralText, colors.neutralBg)).toBeGreaterThanOrEqual(4.5)
    },
  )

  it.each([
    ['clair', LIGHT_COLORS],
    ['sombre', DARK_COLORS],
  ] as [string, SemanticColors][])(
    'gardent le vermillon lisible comme repère en thème %s',
    (_theme, colors) => {
      expect(contrast(colors.accent, colors.bg)).toBeGreaterThanOrEqual(3)
    },
  )

  it('distingue le danger cramoisi du vermillon', () => {
    expect(LIGHT_COLORS.dangerSolid).not.toBe(LIGHT_COLORS.accent)
    expect(DARK_COLORS.dangerText).not.toBe(DARK_COLORS.accent)
  })
})

describe('variables CSS', () => {
  it('nomment chaque rôle avec le préfixe du projet, en kebab-case', () => {
    const variables = toColorVariables(LIGHT_COLORS)

    expect(variables['--jl-bg']).toBe('#fbf9f5')
    expect(variables['--jl-border-strong']).toBe('#cfc8b9')
    expect(variables['--jl-danger-solid-hover']).toBe('#a30f35')
    expect(Object.keys(variables)).toHaveLength(Object.keys(LIGHT_COLORS).length)
  })

  it('exposent espacement, mouvement et dimensions', () => {
    const variables = toSharedVariables()

    expect(variables['--jl-s1']).toBe('0.25rem')
    expect(variables['--jl-s8']).toBe('4rem')
    expect(SPACING_SCALE).toHaveLength(8)
    expect(variables['--jl-ease']).toBe(MOTION['ease'])
    expect(variables['--jl-dur-fast']).toBe('150ms')
    expect(variables['--jl-row-h']).toBe('3.75rem')
    expect(variables['--jl-nav-w']).toBe('15.5rem')
    expect(variables['--jl-fs-page']).toBe('2.375rem')
    expect(variables['--jl-radius']).toBe('0.625rem')
  })

  it('convertit les pixels en rem', () => {
    expect(toRem(16)).toBe('1rem')
    expect(toRem(14.5)).toBe('0.90625rem')
  })
})
