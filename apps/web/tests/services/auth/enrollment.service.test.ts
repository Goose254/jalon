import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  completeEnrollment,
  confirmTotpEnrollment,
  enrollPasskey,
  fetchInvitation,
  setInvitationPassword,
  startTotpEnrollment,
} from '@/services/auth/enrollment.service'
import { FAKE_RECOVERY_CODES, mockAuthApi } from '@tests/utils/authApi'

vi.mock('@/services/auth/webauthn.service', () => ({
  promptRegistration: vi.fn(async () => ({ id: 'cred', rawId: 'cred', type: 'public-key' })),
}))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('invitation', () => {
  it('lit le lien et encode le jeton dans le chemin', async () => {
    const { fetchMock } = mockAuthApi({
      'GET /api/auth/invitations/a%2Fb': { body: { email: 'a@example.com', purpose: 'invite' } },
    })

    await expect(fetchInvitation('a/b')).resolves.toEqual({
      email: 'a@example.com',
      purpose: 'invite',
    })
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/invitations/a%2Fb', expect.anything())
  })

  it('envoie le mot de passe sous le nom de champ du serveur', async () => {
    const { sent } = mockAuthApi({
      'POST /api/auth/invitations/tok/password': { body: { stage: 'enrollment' } },
    })

    await setInvitationPassword('tok', 'une phrase de passe')

    expect(sent['POST /api/auth/invitations/tok/password']).toEqual([
      { password: 'une phrase de passe' },
    ])
  })

  it('laisse un 404 remonter : le lien est mort', async () => {
    mockAuthApi({})

    await expect(fetchInvitation('mort')).rejects.toMatchObject({ status: 404 })
  })
})

describe('enrôlement', () => {
  it("démarre puis confirme l'application d'authentification", async () => {
    const { sent } = mockAuthApi({
      'POST /api/auth/enrollment/totp/start': {
        body: { secret: 'ABCDEFGH', otpauthUri: 'otpauth://totp/x?secret=ABCDEFGH' },
      },
      'POST /api/auth/enrollment/totp/confirm': { body: { recoveryCodes: FAKE_RECOVERY_CODES } },
    })

    await expect(startTotpEnrollment()).resolves.toEqual({
      secret: 'ABCDEFGH',
      otpauthUri: 'otpauth://totp/x?secret=ABCDEFGH',
    })
    await expect(confirmTotpEnrollment('123456')).resolves.toEqual({
      recoveryCodes: FAKE_RECOVERY_CODES,
    })
    expect(sent['POST /api/auth/enrollment/totp/confirm']).toEqual([{ code: '123456' }])
  })

  it("enregistre une clé d'accès et renvoie les codes de secours", async () => {
    const { sent } = mockAuthApi({
      'POST /api/auth/enrollment/passkey/options': { body: { challenge: 'abc' } },
      'POST /api/auth/enrollment/passkey/verify': { body: { recoveryCodes: FAKE_RECOVERY_CODES } },
    })

    await expect(enrollPasskey()).resolves.toEqual({ recoveryCodes: FAKE_RECOVERY_CODES })
    expect(sent['POST /api/auth/enrollment/passkey/verify']).toEqual([
      { response: { id: 'cred', rawId: 'cred', type: 'public-key' } },
    ])
  })

  it('active le compte en accusant réception des codes', async () => {
    const { sent } = mockAuthApi({ 'POST /api/auth/enrollment/complete': { body: { id: 'u1' } } })

    await completeEnrollment()

    expect(sent['POST /api/auth/enrollment/complete']).toEqual([{ acknowledged: true }])
  })

  it('ne redirige pas sur un 401 : le parcours revient au mot de passe', async () => {
    mockAuthApi({ 'POST /api/auth/enrollment/totp/start': { status: 401 } })
    const assign = vi.fn()
    vi.stubGlobal('location', { pathname: '/invitation/x', assign })

    await expect(startTotpEnrollment()).rejects.toMatchObject({ status: 401 })
    expect(assign).not.toHaveBeenCalled()
  })
})
