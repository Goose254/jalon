import { describe, expect, it } from 'vitest'

import { ApiClientError } from '@/services/api/client'
import { planningErrorKey } from '@/utils/planningError.utils'

const refusal = (status: number, reason?: string): ApiClientError =>
  new ApiClientError(status, 'refus', reason === undefined ? {} : { reason })

describe('planningErrorKey', () => {
  it("rend le motif nommé d'un 409", () => {
    expect(planningErrorKey(refusal(409, 'sprint_already_active'))).toBe('sprint_already_active')
    expect(planningErrorKey(refusal(409, 'transition_not_allowed'))).toBe('transition_not_allowed')
    expect(planningErrorKey(refusal(409, 'stale'))).toBe('stale')
  })

  it('retombe sur le statut quand le motif est inconnu', () => {
    expect(planningErrorKey(refusal(403))).toBe('forbidden')
    expect(planningErrorKey(refusal(404))).toBe('notFound')
    expect(planningErrorKey(refusal(400))).toBe('invalid')
    expect(planningErrorKey(refusal(409, 'autre'))).toBe('generic')
    expect(planningErrorKey(new Error('réseau'))).toBe('generic')
  })
})
