import { describe, expect, it } from 'vitest'

import { memberErrorKey } from '@/pages/projects/members/memberError.utils'
import { settingsErrorKey } from '@/pages/projects/settings/settingsError.utils'
import { ApiClientError } from '@/services/api/client'

const refusal = (status: number, reason?: string): ApiClientError =>
  new ApiClientError(status, 'x', reason === undefined ? {} : { reason })

describe('memberErrorKey', () => {
  it.each([
    [409, 'last_admin', 'last_admin'],
    [409, 'inactive_user', 'inactive_user'],
    [409, 'already_member', 'already_member'],
    [403, undefined, 'forbidden'],
    [404, undefined, 'notFound'],
    [409, 'inconnu', 'generic'],
    [500, undefined, 'generic'],
  ])('lit %s %s comme %s', (status: number, reason: string | undefined, key: string) => {
    expect(memberErrorKey(refusal(status, reason))).toBe(key)
  })

  it('traite une erreur réseau comme un échec général', () => {
    expect(memberErrorKey(new TypeError('network'))).toBe('generic')
  })
})

describe('settingsErrorKey', () => {
  it('distingue le compte inactif, les droits retirés, le projet disparu et le reste', () => {
    expect(settingsErrorKey(refusal(409, 'inactive_user'))).toBe('inactive_user')
    expect(settingsErrorKey(refusal(403))).toBe('forbidden')
    expect(settingsErrorKey(refusal(404))).toBe('notFound')
    expect(settingsErrorKey(refusal(500))).toBe('generic')
  })
})
