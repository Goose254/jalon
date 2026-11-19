import { describe, expect, it } from 'vitest'

import {
  PAGE_ICON_COLORS,
  PAGE_ICONS,
  PAGE_KINDS,
  isPageIcon,
  isPageIconColor,
} from '../src/index.js'

describe('catalogue des icônes de page', () => {
  it('compte une quarantaine de noms uniques, en minuscules sans espace', () => {
    expect(PAGE_ICONS.length).toBeGreaterThanOrEqual(40)
    expect(new Set(PAGE_ICONS).size).toBe(PAGE_ICONS.length)
    for (const name of PAGE_ICONS) {
      expect(name).toMatch(/^[a-z]+$/)
    }
  })

  it('contient les noms de départ et reconnaît ce qui est dans le catalogue seulement', () => {
    for (const name of ['folder', 'book', 'rocket', 'bug', 'calendar', 'shield', 'lightbulb']) {
      expect(isPageIcon(name)).toBe(true)
    }
    expect(isPageIcon('emoji')).toBe(false)
    expect(isPageIcon('\u{1F680}')).toBe(false)
    expect(isPageIcon(null)).toBe(false)
  })

  it('nomme des couleurs, jamais des valeurs', () => {
    for (const name of PAGE_ICON_COLORS) {
      expect(name).not.toMatch(/^#|rgb|hsl/)
      expect(isPageIconColor(name)).toBe(true)
    }
    expect(isPageIconColor('#ff0000')).toBe(false)
  })

  it('distingue la page et le dossier', () => {
    expect([...PAGE_KINDS]).toEqual(['page', 'folder'])
  })
})
