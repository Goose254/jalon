import { describe, expect, it } from 'vitest'

import { definitionErrorKey } from '@/pages/projects/settings/shared/definitionError.utils'
import { ApiClientError } from '@/services/api/client'

const failure = (status: number, payload: unknown = {}): Error =>
  new ApiClientError(status, 'x', payload)

describe('definitionErrorKey', () => {
  it.each([
    'name_taken',
    'limit_reached',
    'last_status',
    'last_done_status',
    'status_in_use',
    'type_in_use',
    'epic_has_children',
    'field_in_use',
    'option_in_use',
    'recurrence_limit',
    'recurrence_invalid',
    'project_archived',
  ])('reconnaît le motif %s', (reason: string) => {
    expect(definitionErrorKey(failure(409, { reason }))).toBe(reason)
  })

  it('distingue droit retiré, élément disparu et échec générique', () => {
    expect(definitionErrorKey(failure(403))).toBe('forbidden')
    expect(definitionErrorKey(failure(404))).toBe('notFound')
    expect(definitionErrorKey(failure(429))).toBe('tooMany')
    expect(definitionErrorKey(failure(500))).toBe('generic')
    expect(definitionErrorKey(failure(409, { reason: 'inconnu' }))).toBe('generic')
    expect(definitionErrorKey(new Error('réseau'))).toBe('generic')
  })
})
