import { describe, expect, it } from 'vitest'

import { highlightSegments } from '@/utils/highlight.utils'

describe('highlightSegments', () => {
  it('coupe le texte autour des passages', () => {
    expect(highlightSegments('Page de connexion', [{ start: 8, end: 17 }])).toEqual([
      { text: 'Page de ', match: false },
      { text: 'connexion', match: true },
    ])
  })

  it('fusionne les passages qui se chevauchent et ramène ceux qui dépassent', () => {
    expect(
      highlightSegments('abcdef', [
        { start: 3, end: 10 },
        { start: 1, end: 4 },
      ]),
    ).toEqual([
      { text: 'a', match: false },
      { text: 'bcdef', match: true },
    ])
  })

  it("écarte les passages vides ou à l'envers et rend le texte entier sans passage", () => {
    expect(
      highlightSegments('abc', [
        { start: 2, end: 2 },
        { start: 3, end: 1 },
      ]),
    ).toEqual([{ text: 'abc', match: false }])
    expect(highlightSegments('', [{ start: 0, end: 4 }])).toEqual([])
  })

  it('ne touche jamais au contenu : le balisage reste du texte', () => {
    expect(highlightSegments('<b>x</b>', [{ start: 3, end: 4 }])).toEqual([
      { text: '<b>', match: false },
      { text: 'x', match: true },
      { text: '</b>', match: false },
    ])
  })
})
