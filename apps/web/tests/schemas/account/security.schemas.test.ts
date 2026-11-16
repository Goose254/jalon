import { describe, expect, it } from 'vitest'

import {
  isTotpCode,
  parsePasswordReason,
  parseSecuritySummary,
  passwordFormSchema,
} from '@/schemas/account/security.schemas'
import { parseSessions } from '@/schemas/account/sessions.schemas'

describe('schémas du compte', () => {
  it("lit l'état de sécurité et refuse un mode de connexion inconnu", () => {
    const summary = {
      signInMethod: 'gitlab',
      passwordSet: false,
      totpEnrolled: false,
      passkeyCount: 0,
      recoveryCodesLeft: 0,
    }

    expect(parseSecuritySummary(summary)).toEqual(summary)
    expect(() => parseSecuritySummary({ ...summary, signInMethod: 'ldap' })).toThrow()
  })

  it('lit le motif de refus du mot de passe, ou null', () => {
    expect(parsePasswordReason({ reason: 'common' })).toBe('common')
    expect(parsePasswordReason({ reason: 'autre' })).toBeNull()
    expect(parsePasswordReason(null)).toBeNull()
  })

  it('exige le mot de passe actuel et 12 caractères au nouveau', () => {
    expect(
      passwordFormSchema.safeParse({ currentPassword: '', newPassword: 'x'.repeat(12) }).success,
    ).toBe(false)
    expect(
      passwordFormSchema.safeParse({ currentPassword: 'a', newPassword: 'x'.repeat(11) }).success,
    ).toBe(false)
    expect(
      passwordFormSchema.safeParse({ currentPassword: 'a', newPassword: 'x'.repeat(12) }).success,
    ).toBe(true)
  })

  it('reconnaît un code à six chiffres', () => {
    expect(isTotpCode('123456')).toBe(true)
    expect(isTotpCode('12345')).toBe(false)
    expect(isTotpCode('12345a')).toBe(false)
  })

  it('lit la liste des sessions et refuse une session sans référence', () => {
    const session = { ref: 'r', userAgent: null, ip: null, lastSeenAt: 'x', current: false }

    expect(parseSessions({ sessions: [session] })).toEqual([session])
    expect(() => parseSessions({ sessions: [{ ...session, ref: 3 }] })).toThrow()
  })
})
