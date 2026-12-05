import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { selfCandidate, useSelfAssignee } from '@/hooks/issues/useSelfAssignee'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthUser } from '@/types/auth/auth.types'

const ADA: AuthUser = {
  id: 'u1',
  email: 'ada@example.com',
  displayName: 'Ada Admin',
  isInstanceAdmin: false,
  instancePermissions: [],
  avatar: { kind: 'initials', color: 'ok' },
}
const READ = ['project.read' as const]

afterEach(() => {
  useAuthStore.setState({ user: null })
})

describe('selfCandidate', () => {
  it('rend la personne connectée, avec son avatar, quand elle lit le projet et n est pas déjà responsable', () => {
    const expected = { id: 'u1', displayName: 'Ada Admin', avatar: ADA.avatar }

    expect(selfCandidate(ADA, READ, null)).toEqual(expected)
    expect(selfCandidate(ADA, READ, 'u2')).toEqual(expected)
  })

  it('ne propose rien quand elle est déjà responsable', () => {
    expect(selfCandidate(ADA, READ, 'u1')).toBeNull()
  })

  it('ne propose rien quand le serveur ne lui donne pas la lecture du projet', () => {
    expect(selfCandidate(ADA, [], null)).toBeNull()
  })

  it('ne propose rien sans session', () => {
    expect(selfCandidate(null, READ, null)).toBeNull()
  })
})

describe('useSelfAssignee', () => {
  it('rend la personne connectée, sans dépendre d une liste de personnes chargée', () => {
    useAuthStore.setState({ user: ADA })
    const { result } = renderHook(() => useSelfAssignee(READ, null))

    expect(result.current.person).toMatchObject({ id: 'u1', displayName: 'Ada Admin' })
  })

  it('ne rend personne sans personne connectée', () => {
    const { result } = renderHook(() => useSelfAssignee(READ, null))

    expect(result.current.person).toBeNull()
  })
})
