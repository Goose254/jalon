import { describe, expect, it } from 'vitest'

import { spaceErrorKey } from '@/pages/spaces/shared/spaceError.utils'
import { ApiClientError } from '@/services/api/client'

const error = (status: number, payload: unknown = null): ApiClientError =>
  new ApiClientError(status, '', payload)

describe('spaceErrorKey', () => {
  it.each([
    'key_taken',
    'space_archived',
    'page_has_children',
    'page_subtree_protected',
    'restriction_empty',
    'restriction_lockout',
    'attachment_in_use',
    'page_attachment_limit',
    'last_admin',
  ])('nomme le motif %s', (reason: string) => {
    expect(spaceErrorKey(error(409, { reason }))).toBe(reason)
  })

  it('traduit les statuts', () => {
    expect(spaceErrorKey(error(403))).toBe('forbidden')
    expect(spaceErrorKey(error(404))).toBe('notFound')
    expect(spaceErrorKey(error(413))).toBe('tooLarge')
    expect(spaceErrorKey(error(400))).toBe('invalid')
    expect(spaceErrorKey(error(500))).toBe('generic')
    expect(spaceErrorKey(new Error('x'))).toBe('generic')
  })

  it('ignore un motif inconnu', () => {
    expect(spaceErrorKey(error(409, { reason: 'inconnu' }))).toBe('generic')
  })
})
