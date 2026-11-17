import { describe, expect, it } from 'vitest'

import { COLLAB_CLOSE, COLLAB_STOP_CODES, collabColorOf } from '../src/index.js'

describe('collabColorOf', () => {
  it('rend un hexadécimal à six chiffres, stable pour un même compte', () => {
    const id = '0199a000-0000-7000-8000-000000000001'

    expect(collabColorOf(id)).toMatch(/^#[0-9a-f]{6}$/)
    expect(collabColorOf(id)).toBe(collabColorOf(id))
    expect(collabColorOf(id)).not.toBe(collabColorOf('0199a000-0000-7000-8000-000000000002'))
  })
})

describe('codes de fermeture', () => {
  it("sont distincts et dans la plage des applications, et le client s'arrête sur les refus", () => {
    const codes = Object.values(COLLAB_CLOSE)

    expect(new Set(codes).size).toBe(codes.length)
    expect(codes.every((code) => code >= 4000 && code <= 4999)).toBe(true)
    expect(COLLAB_STOP_CODES).toContain(COLLAB_CLOSE.unauthenticated)
    expect(COLLAB_STOP_CODES).toContain(COLLAB_CLOSE.forbidden)
    expect(COLLAB_STOP_CODES).not.toContain(COLLAB_CLOSE.readOnlyRequired)
  })
})
