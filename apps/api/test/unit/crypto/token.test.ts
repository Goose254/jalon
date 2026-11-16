import { describe, expect, it } from 'vitest'

import { generateToken, hashToken, isToken, safeEqual } from '../../../src/crypto/token.js'

describe('jetons', () => {
  it('génère 256 bits en base64url, différents à chaque appel', () => {
    const first = generateToken()

    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(Buffer.from(first, 'base64url')).toHaveLength(32)
    expect(generateToken()).not.toBe(first)
  })

  it('reconnaît exactement la forme produite', () => {
    expect(isToken(generateToken())).toBe(true)
    for (const value of ['', 'court', 'a'.repeat(44), `${'a'.repeat(42)}*`, 42, null, undefined]) {
      expect(isToken(value), String(value)).toBe(false)
    }
  })

  it('hache en SHA-256 hexadécimal, de façon stable', () => {
    expect(hashToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
  })

  it('compare à temps constant, longueurs différentes comprises', () => {
    expect(safeEqual('abc', 'abc')).toBe(true)
    expect(safeEqual('abc', 'abd')).toBe(false)
    expect(safeEqual('abc', 'abcd')).toBe(false)
    expect(safeEqual('', '')).toBe(true)
  })
})
