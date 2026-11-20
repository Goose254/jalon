import { describe, expect, it } from 'vitest'
import { ZodError } from 'zod'

import {
  checkEmail,
  checkLoginPassword,
  isTotpCode,
  normalizeRecoveryCode,
  parseAuthMethods,
  parseLoginResponse,
} from '@/schemas/auth/login.schemas'

describe('champs de connexion', () => {
  it('exige une adresse e-mail et un mot de passe, sans en juger la valeur', () => {
    expect(checkEmail('   ')).toBe('required')
    expect(checkEmail('camille@example.com')).toBeNull()
    expect(checkLoginPassword('')).toBe('required')
    expect(checkLoginPassword(' ')).toBeNull()
  })

  it("n'accepte que six chiffres comme code d'authentificateur", () => {
    expect(isTotpCode('123456')).toBe(true)
    expect(isTotpCode('12345')).toBe(false)
    expect(isTotpCode('1234567')).toBe(false)
    expect(isTotpCode('12345a')).toBe(false)
  })

  it('met un code de secours en minuscules, sans espace autour', () => {
    expect(normalizeRecoveryCode('  K7M2Q-9XDFA ')).toBe('k7m2q-9xdfa')
  })
})

describe('parseAuthMethods', () => {
  it('lit GitLab et impose le mot de passe', () => {
    expect(parseAuthMethods({ password: true, gitlab: true })).toEqual({
      password: true,
      gitlab: true,
      ssoLabel: 'GitLab',
    })
    expect(parseAuthMethods({ password: true, gitlab: false })).toEqual({
      password: true,
      gitlab: false,
      ssoLabel: 'GitLab',
    })
  })

  it('reprend le libellé du fournisseur donné par le serveur', () => {
    expect(parseAuthMethods({ password: true, gitlab: true, ssoLabel: 'Notre GitLab' })).toEqual({
      password: true,
      gitlab: true,
      ssoLabel: 'Notre GitLab',
    })
  })

  it('ne propose que le mot de passe devant un corps inattendu', () => {
    expect(parseAuthMethods(null)).toEqual({ password: true, gitlab: false, ssoLabel: 'GitLab' })
    expect(parseAuthMethods({ gitlab: 'oui' })).toEqual({
      password: true,
      gitlab: false,
      ssoLabel: 'GitLab',
    })
  })
})

describe('parseLoginResponse', () => {
  it("garde les seconds facteurs connus, dans l'ordre reçu", () => {
    expect(parseLoginResponse({ factors: ['passkey', 'totp', 'sms', 'recovery'] })).toEqual({
      factors: ['passkey', 'totp', 'recovery'],
    })
  })

  it.each([null, {}, { factors: 'totp' }, { factors: [1] }])(
    'refuse %j',
    (payload: unknown): void => {
      expect(() => parseLoginResponse(payload)).toThrow(ZodError)
    },
  )
})
