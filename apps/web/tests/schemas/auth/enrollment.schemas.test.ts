import { describe, expect, it } from 'vitest'
import { ZodError } from 'zod'

import {
  checkNewPassword,
  parseInvitation,
  parsePasswordRefusal,
  parseRecoveryCodes,
  parseTotpEnrollment,
} from '@/schemas/auth/enrollment.schemas'

describe('checkNewPassword', () => {
  it('refuse moins de douze caractères avant toute confirmation', () => {
    expect(checkNewPassword('onze-chars-', 'autre')).toBe('tooShort')
  })

  it('refuse une confirmation différente', () => {
    expect(checkNewPassword('douze-chars-ok', 'douze-chars-ko')).toBe('mismatch')
  })

  it('accepte douze caractères confirmés, sans règle de composition', () => {
    expect(checkNewPassword('aaaaaaaaaaaa', 'aaaaaaaaaaaa')).toBeNull()
  })
})

describe('parseInvitation', () => {
  it("lit l'adresse et l'objet du lien", () => {
    expect(parseInvitation({ email: 'a@example.com', purpose: 'reset', extra: 1 })).toEqual({
      email: 'a@example.com',
      purpose: 'reset',
    })
  })

  it.each([
    null,
    { email: 'a@example.com' },
    { email: 1, purpose: 'invite' },
    { email: 'a', purpose: 'x' },
  ])('refuse %j', (payload: unknown): void => {
    expect(() => parseInvitation(payload)).toThrow(ZodError)
  })
})

describe('parsePasswordRefusal', () => {
  it('lit les trois motifs du serveur', () => {
    expect(parsePasswordRefusal({ reason: 'too_short' })).toBe('too_short')
    expect(parsePasswordRefusal({ reason: 'too_long' })).toBe('too_long')
    expect(parsePasswordRefusal({ reason: 'common' })).toBe('common')
  })

  it('ignore un motif absent ou inconnu', () => {
    expect(parsePasswordRefusal({ reason: 'autre' })).toBeNull()
    expect(parsePasswordRefusal(null)).toBeNull()
  })
})

describe('parseTotpEnrollment et parseRecoveryCodes', () => {
  it('lisent le secret et les codes', () => {
    expect(parseTotpEnrollment({ secret: 'ABCD', otpauthUri: 'otpauth://totp/x' })).toEqual({
      secret: 'ABCD',
      otpauthUri: 'otpauth://totp/x',
    })
    expect(parseRecoveryCodes({ recoveryCodes: ['a', 'b'] })).toEqual({ recoveryCodes: ['a', 'b'] })
  })

  it('refusent un corps incomplet', () => {
    expect(() => parseTotpEnrollment({ secret: 'ABCD' })).toThrow(ZodError)
    expect(() => parseRecoveryCodes({ recoveryCodes: [1] })).toThrow(ZodError)
  })
})
