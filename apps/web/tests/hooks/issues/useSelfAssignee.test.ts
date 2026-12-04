import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { selfCandidate, useSelfAssignee } from '@/hooks/issues/useSelfAssignee'
import { useAuthStore } from '@/store/useAuthStore'

const ADA = { id: 'u1', displayName: 'Ada Admin' }
const SAM = { id: 'u2', displayName: 'Sam Durand' }
const PEOPLE = [ADA, SAM]

afterEach(() => {
  useAuthStore.setState({ user: null })
})

describe('selfCandidate', () => {
  it('rend la personne connectée quand elle est désignable et pas déjà responsable', () => {
    expect(selfCandidate(PEOPLE, 'u1', null)).toEqual(ADA)
    expect(selfCandidate(PEOPLE, 'u1', 'u2')).toEqual(ADA)
  })

  it('ne propose rien quand elle est déjà responsable', () => {
    expect(selfCandidate(PEOPLE, 'u1', 'u1')).toBeNull()
  })

  it('ne propose rien quand elle ne figure pas parmi les personnes désignables', () => {
    expect(selfCandidate([SAM], 'u1', null)).toBeNull()
  })

  it('ne propose rien sans session', () => {
    expect(selfCandidate(PEOPLE, null, null)).toBeNull()
  })
})

describe('useSelfAssignee', () => {
  it("épingle l'option « M'assigner » avec le nom et la mention (moi)", () => {
    useAuthStore.setState({
      user: { id: 'u1', email: 'ada@example.com', displayName: 'Ada Admin' } as never,
    })
    const { result } = renderHook(() => useSelfAssignee(PEOPLE, null))

    expect(result.current).toEqual({
      person: ADA,
      options: [{ value: 'u1', label: "M'assigner : Ada Admin (moi)" }],
    })
  })

  it('ne rend aucune option sans personne connectée', () => {
    const { result } = renderHook(() => useSelfAssignee(PEOPLE, null))

    expect(result.current.options).toEqual([])
  })
})
