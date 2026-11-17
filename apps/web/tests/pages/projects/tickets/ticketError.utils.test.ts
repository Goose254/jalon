import { describe, expect, it } from 'vitest'

import { ticketErrorKey } from '@/pages/projects/tickets/shared/ticketError.utils'
import { ApiClientError } from '@/services/api/client'

const error = (status: number, payload: unknown = null): Error =>
  new ApiClientError(status, '', payload)

describe('ticketErrorKey', () => {
  it.each([
    [409, { reason: 'stale' }, 'stale'],
    [409, { reason: 'required_field_missing', fields: ['a'] }, 'required_field_missing'],
    [409, { reason: 'attachment_limit' }, 'attachment_limit'],
    [409, { reason: 'link_exists' }, 'link_exists'],
    [409, { reason: 'invalid_parent' }, 'invalid_parent'],
    [403, null, 'forbidden'],
    [404, null, 'notFound'],
    [413, null, 'tooLarge'],
    [400, null, 'invalid'],
    [500, null, 'generic'],
  ])('%s %j donne %s', (status, payload, key) => {
    expect(ticketErrorKey(error(status, payload))).toBe(key)
  })

  it('traite une erreur sans statut comme générique', () => {
    expect(ticketErrorKey(new Error('réseau'))).toBe('generic')
  })
})
