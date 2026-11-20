import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  fetchAuthMethods,
  signInWithPasskey,
  startOidcSignIn,
  submitCredentials,
  submitRecoveryCode,
  submitTotpCode,
} from '@/services/auth/login.service'
import { mockAuthApi } from '@tests/utils/authApi'

vi.mock('@/services/auth/webauthn.service', () => ({
  promptAuthentication: vi.fn(async () => ({ id: 'cred', rawId: 'cred', type: 'public-key' })),
}))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchAuthMethods', () => {
  it('lit les méthodes offertes', async () => {
    mockAuthApi({ 'GET /api/auth/methods': { body: { password: true, gitlab: true } } })

    await expect(fetchAuthMethods()).resolves.toEqual({
      password: true,
      gitlab: true,
      ssoLabel: 'GitLab',
    })
  })

  it('traite un 404 comme « mot de passe seulement »', async () => {
    mockAuthApi({})

    await expect(fetchAuthMethods()).resolves.toEqual({
      password: true,
      gitlab: false,
      ssoLabel: 'GitLab',
    })
  })

  it('laisse remonter les autres échecs', async () => {
    mockAuthApi({ 'GET /api/auth/methods': { status: 500 } })

    await expect(fetchAuthMethods()).rejects.toMatchObject({ status: 500 })
  })
})

describe('startOidcSignIn', () => {
  it("navigue vers le départ GitLab, avec le jeton d'invitation encodé quand il existe", () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { assign })

    startOidcSignIn()
    startOidcSignIn('tok en/1')

    expect(assign).toHaveBeenNthCalledWith(1, '/api/auth/oidc/start')
    expect(assign).toHaveBeenNthCalledWith(2, '/api/auth/oidc/start?invitation=tok%20en%2F1')
  })
})

describe('connexion locale', () => {
  it('envoie les identifiants et lit les seconds facteurs', async () => {
    const { sent } = mockAuthApi({
      'POST /api/auth/login': { body: { factors: ['totp', 'recovery'], pendingId: 'x' } },
    })

    await expect(
      submitCredentials({ email: 'camille@example.com', password: 'secret-value' }),
    ).resolves.toEqual({ factors: ['totp', 'recovery'] })
    expect(sent['POST /api/auth/login']).toEqual([
      { email: 'camille@example.com', password: 'secret-value' },
    ])
  })

  it('envoie le code sous le nom de champ du serveur', async () => {
    const { sent } = mockAuthApi({
      'POST /api/auth/login/totp': { status: 204 },
      'POST /api/auth/login/recovery': { status: 204 },
    })

    await submitTotpCode('123456')
    await submitRecoveryCode('aaaaa-11111')

    expect(sent['POST /api/auth/login/totp']).toEqual([{ code: '123456' }])
    expect(sent['POST /api/auth/login/recovery']).toEqual([{ code: 'aaaaa-11111' }])
  })

  it('ne redirige pas sur un 401 : le parcours décide', async () => {
    mockAuthApi({ 'POST /api/auth/login': { status: 401 } })
    const assign = vi.fn()
    vi.stubGlobal('location', { pathname: '/invitation/x', assign })

    await expect(submitCredentials({ email: 'a', password: 'b' })).rejects.toMatchObject({
      status: 401,
    })
    expect(assign).not.toHaveBeenCalled()
  })

  it("enchaîne options, invite du navigateur puis vérification pour une clé d'accès", async () => {
    const { fetchMock, sent } = mockAuthApi({
      'POST /api/auth/login/passkey/options': { body: { challenge: 'abc' } },
      'POST /api/auth/login/passkey/verify': { status: 204 },
    })

    await signInWithPasskey()

    expect(fetchMock.mock.calls.map((call: unknown[]): unknown => call[0])).toEqual([
      '/api/auth/login/passkey/options',
      '/api/auth/login/passkey/verify',
    ])
    expect(sent['POST /api/auth/login/passkey/verify']).toEqual([
      { response: { id: 'cred', rawId: 'cred', type: 'public-key' } },
    ])
  })
})
