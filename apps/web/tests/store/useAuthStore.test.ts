import { beforeEach, describe, expect, it } from 'vitest'

import { useAuthStore } from '@/store/useAuthStore'
import type { AuthUser } from '@/types/auth/auth.types'

const user: AuthUser = {
  id: 'u1',
  email: 'ada@example.test',
  displayName: 'Ada',
  isInstanceAdmin: true,
  instancePermissions: ['instance.users.manage'],
}

describe('useAuthStore', () => {
  beforeEach((): void => {
    useAuthStore.getState().clear()
  })

  it('démarre sans session', () => {
    expect(useAuthStore.getState().user).toBeNull()
  })

  it('enregistre puis oublie la personne connectée', () => {
    useAuthStore.getState().setUser(user)
    expect(useAuthStore.getState().user).toEqual(user)

    useAuthStore.getState().clear()
    expect(useAuthStore.getState().user).toBeNull()
  })
})
