import { describe, expect, it } from 'vitest'

import { conflictReasonOf } from '@/services/admin/authzFailure.utils'
import { ApiClientError } from '@/services/api/client'

describe('conflictReasonOf', () => {
  it("lit le motif nommé d'un 409", () => {
    const error = new ApiClientError(409, 'x', { statusCode: 409, reason: 'last_admin' })

    expect(conflictReasonOf(error)).toBe('last_admin')
  })

  it('ignore un motif inconnu, un autre statut et une autre erreur', () => {
    expect(
      conflictReasonOf(new ApiClientError(409, 'x', { reason: 'future_reason' })),
    ).toBeUndefined()
    expect(conflictReasonOf(new ApiClientError(403, 'x', { reason: 'last_admin' }))).toBeUndefined()
    expect(conflictReasonOf(new Error('x'))).toBeUndefined()
    expect(conflictReasonOf(new ApiClientError(409, 'x', null))).toBeUndefined()
  })
})
