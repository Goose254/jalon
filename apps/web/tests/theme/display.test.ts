import { beforeEach, describe, expect, it } from 'vitest'

import {
  DEFAULT_DISPLAY,
  DENSITY_FACTORS,
  DISPLAY_STORAGE_KEY,
  FONT_SCALE_FACTORS,
  applyDisplay,
  readLocalDisplay,
  writeLocalDisplay,
} from '@/theme/display'

describe("préférence d'affichage", () => {
  beforeEach((): void => {
    window.localStorage.clear()
    document.documentElement.removeAttribute('style')
  })

  it('pose un multiplicateur pour le texte et un pour les espacements sur la racine', () => {
    applyDisplay({ fontScale: 'xlarge', density: 'compact' })

    const style: CSSStyleDeclaration = document.documentElement.style
    expect(style.getPropertyValue('--jl-text-scale')).toBe('1.25')
    expect(style.getPropertyValue('--jl-space-scale')).toBe('0.8')
  })

  it("range les tailles et les densités dans l'ordre croissant, le choix normal valant 1", () => {
    const sizes: number[] = Object.values(FONT_SCALE_FACTORS)
    const densities: number[] = Object.values(DENSITY_FACTORS)

    expect([...sizes].sort((a: number, b: number): number => a - b)).toEqual(sizes)
    expect([...densities].sort((a: number, b: number): number => a - b)).toEqual(densities)
    expect(FONT_SCALE_FACTORS.normal).toBe(1)
    expect(DENSITY_FACTORS.normal).toBe(1)
  })

  it("garde le choix avec les multiplicateurs que le script d'amorce lit", () => {
    writeLocalDisplay({ fontScale: 'large', density: 'airy' })

    const raw = JSON.parse(window.localStorage.getItem(DISPLAY_STORAGE_KEY) ?? '{}')
    expect(raw).toEqual({ fontScale: 'large', density: 'airy', text: 1.1, space: 1.25 })
    expect(readLocalDisplay()).toEqual({ fontScale: 'large', density: 'airy' })
  })

  it("revient aux valeurs d'origine pour un stockage vide, illisible ou hors liste", () => {
    expect(readLocalDisplay()).toEqual(DEFAULT_DISPLAY)
    window.localStorage.setItem(DISPLAY_STORAGE_KEY, '{pas du json')
    expect(readLocalDisplay()).toEqual(DEFAULT_DISPLAY)
    window.localStorage.setItem(
      DISPLAY_STORAGE_KEY,
      JSON.stringify({ fontScale: 'enorme', density: 'dense' }),
    )
    expect(readLocalDisplay()).toEqual(DEFAULT_DISPLAY)
  })
})
