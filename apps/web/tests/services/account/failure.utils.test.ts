import { describe, expect, it } from 'vitest'

import { classifyAccountFailure } from '@/services/account/failure.utils'
import { ApiClientError } from '@/services/api/client'

describe('classifyAccountFailure', () => {
  it.each([
    [400, 'rejected'],
    [401, 'unauthorized'],
    [403, 'wrongPassword'],
    [404, 'notFound'],
    [409, 'conflict'],
    [429, 'throttled'],
    [500, 'unknown'],
  ] as const)('statut %i : %s', (status: number, kind: string) => {
    expect(classifyAccountFailure(new ApiClientError(status, 'x', null))).toBe(kind)
  })

  it('une erreur hors API est inconnue', () => {
    expect(classifyAccountFailure(new Error('réseau'))).toBe('unknown')
  })
})
