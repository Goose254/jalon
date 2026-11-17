import { describe, expect, it } from 'vitest'

import { ApiClientError } from '@/services/api/client'
import { reasonOf, statusOf } from '@/services/api/error.utils'

describe('statusOf et reasonOf', () => {
  it("lisent le statut et le motif d'un refus de l'API", () => {
    const error = new ApiClientError(409, 'x', { statusCode: 409, reason: 'last_admin' })

    expect(statusOf(error)).toBe(409)
    expect(reasonOf(error)).toBe('last_admin')
  })

  it('ne renvoient rien pour une autre erreur ou un corps sans motif', () => {
    expect(statusOf(new Error('x'))).toBeUndefined()
    expect(reasonOf(new Error('x'))).toBeUndefined()
    expect(reasonOf(new ApiClientError(409, 'x', null))).toBeUndefined()
    expect(reasonOf(new ApiClientError(409, 'x', { reason: 3 }))).toBeUndefined()
  })
})
