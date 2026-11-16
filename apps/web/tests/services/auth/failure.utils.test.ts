import { describe, expect, it } from 'vitest'

import { ApiClientError } from '@/services/api/client'
import { classifyFailure, isPendingExpired } from '@/services/auth/failure.utils'

describe('classifyFailure', () => {
  it.each([
    [401, 'unauthorized'],
    [400, 'rejected'],
    [404, 'notFound'],
    [409, 'conflict'],
    [429, 'throttled'],
    [500, 'unknown'],
  ])('classe un %i en %s', (status: number, kind: string): void => {
    expect(classifyFailure(new ApiClientError(status, 'x', null))).toBe(kind)
  })

  it('classe une erreur hors API en inconnue', () => {
    expect(classifyFailure(new TypeError('network'))).toBe('unknown')
    expect(classifyFailure(null)).toBe('unknown')
  })
})

describe('isPendingExpired', () => {
  it("reconnaît la 401 portant le motif d'état en attente expiré", () => {
    const error: ApiClientError = new ApiClientError(401, 'x', {
      statusCode: 401,
      message: 'Authentification requise.',
      reason: 'pending_expired',
    })

    expect(isPendingExpired(error)).toBe(true)
  })

  it('refuse une 401 sans motif, un autre motif, un autre statut et une erreur hors API', () => {
    expect(isPendingExpired(new ApiClientError(401, 'x', { statusCode: 401 }))).toBe(false)
    expect(isPendingExpired(new ApiClientError(401, 'x', { reason: 'other' }))).toBe(false)
    expect(isPendingExpired(new ApiClientError(401, 'x', null))).toBe(false)
    expect(isPendingExpired(new ApiClientError(400, 'x', { reason: 'pending_expired' }))).toBe(
      false,
    )
    expect(isPendingExpired(new TypeError('network'))).toBe(false)
  })
})
