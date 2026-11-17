import { describe, expect, it } from 'vitest'

import { releaseErrorKey } from '@/pages/projects/releases/shared/releaseError.utils'
import { percentOf } from '@/pages/projects/releases/shared/releases.utils'
import { ApiClientError } from '@/services/api/client'

const refusal = (status: number, reason?: string): ApiClientError =>
  new ApiClientError(status, 'Refus', { statusCode: status, ...(reason ? { reason } : {}) })

describe('releaseErrorKey', () => {
  it('nomme les motifs de refus des versions', () => {
    for (const reason of [
      'name_taken',
      'version_in_use',
      'unfinished_tickets',
      'version_archived',
      'version_state',
    ]) {
      expect(releaseErrorKey(refusal(409, reason))).toBe(reason)
    }
  })

  it('se replie sur le statut, puis sur un échec générique', () => {
    expect(releaseErrorKey(refusal(403))).toBe('forbidden')
    expect(releaseErrorKey(refusal(404))).toBe('notFound')
    expect(releaseErrorKey(refusal(400))).toBe('invalid')
    expect(releaseErrorKey(refusal(409, 'autre'))).toBe('generic')
    expect(releaseErrorKey(new Error('réseau'))).toBe('generic')
  })
})

describe('percentOf', () => {
  it('arrondit, borne et ne divise pas par zéro', () => {
    expect(percentOf(1, 3)).toBe(33)
    expect(percentOf(3, 3)).toBe(100)
    expect(percentOf(5, 3)).toBe(100)
    expect(percentOf(0, 0)).toBe(0)
  })
})
