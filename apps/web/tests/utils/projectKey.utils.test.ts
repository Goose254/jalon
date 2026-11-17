import { describe, expect, it } from 'vitest'

import { normalizeProjectKey, suggestProjectKey } from '@/utils/projectKey.utils'

describe('suggestProjectKey', () => {
  it.each([
    ['Refonte du portail', 'RDP'],
    ['Atelier des pâtes', 'ADP'],
    ['Alpha', 'ALP'],
    ['été 2026', 'E2'],
    ['Mon très long nom de projet avec beaucoup de mots', 'MTLNDPABDM'],
  ])('propose %s -> %s', (name: string, key: string) => {
    expect(suggestProjectKey(name)).toBe(key)
  })

  it('ne propose rien quand le nom ne donne pas de clé valide', () => {
    expect(suggestProjectKey('')).toBe('')
    expect(suggestProjectKey('1')).toBe('')
    expect(suggestProjectKey('2026 2027')).toBe('')
  })
})

describe('normalizeProjectKey', () => {
  it('force les majuscules, retire les signes et borne à dix caractères', () => {
    expect(normalizeProjectKey('ab-c d é')).toBe('ABCDE')
    expect(normalizeProjectKey('abcdefghijklmnop')).toBe('ABCDEFGHIJ')
  })
})
