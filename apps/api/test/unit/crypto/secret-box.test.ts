import { describe, expect, it } from 'vitest'

import { open, seal } from '../../../src/crypto/secret-box.js'

const key = Buffer.alloc(32, 3)

describe('chiffrement des secrets', () => {
  it('relit ce qui a été chiffré', () => {
    expect(open(seal('JBSWY3DPEHPK3PXP', key), key)).toBe('JBSWY3DPEHPK3PXP')
  })

  it('ne laisse pas le texte clair dans le résultat et change à chaque appel (IV aléatoire)', () => {
    const first = seal('JBSWY3DPEHPK3PXP', key)

    expect(first.startsWith('v1.')).toBe(true)
    expect(first).not.toContain('JBSWY3DPEHPK3PXP')
    expect(seal('JBSWY3DPEHPK3PXP', key)).not.toBe(first)
  })

  it('refuse une autre clé, une valeur altérée et une forme inconnue', () => {
    const sealed = seal('secret', key)
    const [version, payload] = sealed.split('.') as [string, string]
    const raw = Buffer.from(payload, 'base64url')
    raw[raw.length - 1] = (raw[raw.length - 1] ?? 0) ^ 1

    expect(() => open(sealed, Buffer.alloc(32, 4))).toThrow()
    expect(() => open(`${version}.${raw.toString('base64url')}`, key)).toThrow()
    expect(() => open('v2.abc', key)).toThrow()
    expect(() => open('abc', key)).toThrow()
  })
})
