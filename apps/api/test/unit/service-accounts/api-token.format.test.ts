import { describe, expect, it } from 'vitest'

import {
  API_TOKEN_PREFIX,
  bearerOf,
  generateApiToken,
  isApiToken,
  lastFourOf,
} from '../../../src/service-accounts/tokens/api-token.format.js'

describe("forme d'un jeton d'API", () => {
  it('porte le préfixe, 53 caractères et une somme de contrôle valable', () => {
    const token = generateApiToken()

    expect(token).toMatch(/^jln_[A-Za-z0-9_-]{49}$/)
    expect(token.startsWith(API_TOKEN_PREFIX)).toBe(true)
    expect(isApiToken(token)).toBe(true)
    expect(lastFourOf(token)).toBe(token.slice(-4))
  })

  it('ne répète jamais un jeton', () => {
    expect(new Set(Array.from({ length: 200 }, generateApiToken)).size).toBe(200)
  })

  it('refuse tout ce qui n’est pas un jeton entier et intact, avant toute recherche', () => {
    const token = generateApiToken()
    const flipped = `${token.slice(0, 10)}${token[10] === 'a' ? 'b' : 'a'}${token.slice(11)}`

    for (const value of [
      undefined,
      null,
      42,
      '',
      'jln_',
      token.slice(0, -1),
      `${token}x`,
      ` ${token}`,
      token.replace('jln_', 'xyz_'),
      token.toUpperCase(),
      flipped,
      `${token.slice(0, -1)}!`,
    ]) {
      expect(isApiToken(value), String(value)).toBe(false)
    }
  })

  it("lit le jeton d'un en-tête Bearer, et rien d'autre", () => {
    expect(bearerOf('Bearer abc')).toBe('abc')
    for (const header of [
      undefined,
      '',
      'Bearer',
      'Bearer ',
      'bearer abc',
      'Basic abc',
      'Bearer a b',
      'Bearer  abc',
    ]) {
      expect(bearerOf(header), String(header)).toBeNull()
    }
  })
})
