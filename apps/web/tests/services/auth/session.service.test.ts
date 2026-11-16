import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiClientError } from '@/services/api/client'
import { fetchSession, signOut } from '@/services/auth/session.service'
import { ADMIN_ME, mockSessionFetch, USER_ME } from '@tests/utils/mockSession'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchSession', () => {
  it("donne à un administrateur d'instance la gestion des utilisateurs", async () => {
    mockSessionFetch(ADMIN_ME)

    await expect(fetchSession()).resolves.toEqual({
      id: 'a1',
      email: 'camille.laurent@example.com',
      displayName: 'Camille Laurent',
      isInstanceAdmin: true,
      instancePermissions: ['instance.users.manage'],
    })
  })

  it("ne donne aucune permission d'instance aux autres personnes", async () => {
    mockSessionFetch(USER_ME)

    await expect(fetchSession()).resolves.toMatchObject({
      isInstanceAdmin: false,
      instancePermissions: [],
    })
  })

  it('lève un 401 sans rediriger : le garde de route décide', async () => {
    mockSessionFetch(null)
    const assign = vi.fn()
    vi.stubGlobal('location', { pathname: '/', assign })

    await expect(fetchSession()).rejects.toBeInstanceOf(ApiClientError)
    expect(assign).not.toHaveBeenCalled()
  })
})

describe('signOut', () => {
  it('appelle POST /api/auth/logout', async () => {
    const fetchMock = mockSessionFetch(ADMIN_ME)

    await signOut()

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST' }),
    )
  })
})
