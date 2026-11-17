import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { usePermissions } from '@/hooks/usePermissions'
import { useAuthStore } from '@/store/useAuthStore'

describe('usePermissions', () => {
  beforeEach((): void => {
    useAuthStore.getState().clear()
  })

  it('refuse tout sans session', () => {
    const { result } = renderHook(usePermissions)

    expect(result.current.hasInstancePermission('instance.users.manage')).toBe(false)
  })

  it('accorde uniquement les permissions de la personne connectée', () => {
    const { result } = renderHook(usePermissions)

    act((): void => {
      useAuthStore.getState().setUser({
        id: 'u1',
        email: 'ada@example.test',
        displayName: 'Ada',
        isInstanceAdmin: true,
        instancePermissions: ['instance.users.manage'],
      })
    })

    expect(result.current.hasInstancePermission('instance.users.manage')).toBe(true)
    expect(result.current.hasInstancePermission('issue.create')).toBe(false)
  })
})
