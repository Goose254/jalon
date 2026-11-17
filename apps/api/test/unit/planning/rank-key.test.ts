import { describe, expect, it } from 'vitest'

import { isRankKey, rankBetween } from '../../../src/planning/rank/rank-key.js'

/** Générateur déterministe (mulberry32) : les essais aléatoires se rejouent à l'identique. */
const seeded = (seed: number): (() => number) => {
  let state = seed

  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const isSortedStrictly = (keys: readonly string[]): boolean =>
  keys.every((key, index) => index === 0 || (keys[index - 1] as string) < key)

describe('clés de rang', () => {
  it('donne une clé valide à une liste vide', () => {
    const first = rankBetween(null, null)

    expect(isRankKey(first)).toBe(true)
  })

  it('insère entre deux clés, avant la première et après la dernière', () => {
    const a = rankBetween(null, null)
    const c = rankBetween(a, null)
    const b = rankBetween(a, c)
    const before = rankBetween(null, a)
    const after = rankBetween(c, null)

    expect([before, a, b, c, after]).toEqual([before, a, b, c, after].sort())
    expect(isSortedStrictly([before, a, b, c, after])).toBe(true)
  })

  it('prolonge la forme que la migration pose aux tickets existants', () => {
    expect(isRankKey('d0000')).toBe(true)
    expect(rankBetween('d0000', null) > 'd0000').toBe(true)
    expect(isSortedStrictly(['d0000', rankBetween('d0000', 'd0001'), 'd0001'])).toBe(true)
  })

  it('garde des clés courtes quand on ajoute en fin ou en tête, sans fin de plage', () => {
    let last: string | null = null
    const appended: string[] = []
    for (let i = 0; i < 20_000; i += 1) {
      last = rankBetween(last, null)
      appended.push(last)
    }
    let first: string | null = null
    const prepended: string[] = []
    for (let i = 0; i < 20_000; i += 1) {
      first = rankBetween(null, first)
      prepended.push(first)
    }

    expect(isSortedStrictly(appended)).toBe(true)
    expect(isSortedStrictly([...prepended].reverse())).toBe(true)
    expect(Math.max(...appended.map((key) => key.length))).toBeLessThanOrEqual(5)
    expect(Math.max(...prepended.map((key) => key.length))).toBeLessThanOrEqual(5)
  })

  it('tient mille insertions au même endroit, dans les deux sens, sans collision', () => {
    const keys = [rankBetween(null, null), rankBetween(rankBetween(null, null), null)] as string[]
    // Toujours juste après la première.
    for (let i = 0; i < 1000; i += 1) {
      keys.splice(1, 0, rankBetween(keys[0] as string, keys[1] as string))
    }
    // Toujours juste avant la dernière.
    for (let i = 0; i < 1000; i += 1) {
      keys.splice(
        keys.length - 1,
        0,
        rankBetween(keys[keys.length - 2] as string, keys.at(-1) as string),
      )
    }

    expect(isSortedStrictly(keys)).toBe(true)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('borne la longueur sous un usage réaliste : cent glissements au même endroit', () => {
    const keys = [rankBetween(null, null)] as string[]
    keys.push(rankBetween(keys[0] as string, null))
    for (let i = 0; i < 100; i += 1) {
      keys.splice(1, 0, rankBetween(keys[0] as string, keys[1] as string))
    }

    expect(Math.max(...keys.map((key) => key.length))).toBeLessThanOrEqual(40)
  })

  it("reste ordonné et valide après des milliers d'insertions aléatoires, comme le fait la base en octets", () => {
    const random = seeded(42)
    const keys: string[] = []
    for (let i = 0; i < 4000; i += 1) {
      const at = Math.floor(random() * (keys.length + 1))
      keys.splice(at, 0, rankBetween(keys[at - 1] ?? null, keys[at] ?? null))
    }

    expect(isSortedStrictly(keys)).toBe(true)
    expect(keys.every(isRankKey)).toBe(true)
    expect(Math.max(...keys.map((key) => key.length))).toBeLessThanOrEqual(12)
    // L'ordre d'octets est celui de la comparaison de chaînes de JavaScript : trier ne change rien.
    expect([...keys].sort()).toEqual(keys)
    expect(Buffer.compare(Buffer.from(keys[0] as string), Buffer.from(keys.at(-1) as string))).toBe(
      -1,
    )
  })

  it('refuse des bornes inversées ou égales et des clés invalides', () => {
    const a = rankBetween(null, null)
    const b = rankBetween(a, null)

    expect(() => rankBetween(b, a)).toThrow()
    expect(() => rankBetween(a, a)).toThrow()
    expect(() => rankBetween('a00', null)).toThrow()
    expect(() => rankBetween('é', null)).toThrow()
    expect(isRankKey('')).toBe(false)
    expect(isRankKey('A00000000000000000000000000')).toBe(false)
  })
})
