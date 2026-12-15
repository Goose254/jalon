import { describe, expect, it } from 'vitest'

import { containsNul, guestCommentSchema, hasControlCharacters } from '../src/index.js'

describe('caractères de contrôle dans un texte reçu', () => {
  it.each([
    ['texte simple', false],
    ['tab\tet\nfin\r\nde ligne', false],
    ['accentué, émoji absent', false],
    ['nul\u0000', true],
    ['cloche\u0007', true],
    ['échappement\u001b[0m', true],
    ['effacement\u007f', true],
  ])('%j porte un caractère interdit : %s', (text, expected) => {
    expect(hasControlCharacters(text)).toBe(expected)
  })

  it('trouve un caractère nul à toute profondeur, clés comprises', () => {
    expect(containsNul({ a: [{ b: 'propre' }], c: 1, d: null })).toBe(false)
    expect(containsNul({ a: [{ b: 'sale\u0000' }] })).toBe(true)
    expect(containsNul({ ['cl\u0000e']: 'x' })).toBe(true)
    expect(containsNul('\u0000')).toBe(true)
    expect(containsNul(42)).toBe(false)
  })

  it("refuse le commentaire d'un invité qui porte un caractère de contrôle", () => {
    expect(guestCommentSchema.safeParse({ text: 'a\tb\nc' }).success).toBe(true)
    expect(guestCommentSchema.safeParse({ text: 'a\u0000' }).success).toBe(false)
    expect(guestCommentSchema.safeParse({ text: 'a\u0008' }).success).toBe(false)
  })
})
