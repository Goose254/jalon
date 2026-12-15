import { describe, expect, it } from 'vitest'

import { scopeErrorKey, shareErrorKey } from '@/pages/guests/guestErrors.utils'
import { ApiClientError } from '@/services/api/client'

const refusal = (status: number, reason?: string): ApiClientError =>
  new ApiClientError(
    status,
    'refus',
    reason === undefined ? { statusCode: status } : { statusCode: status, reason },
  )

describe('textes des refus sur les invités', () => {
  it('nomme les motifs connus des partages, la date refusée et le droit retiré', () => {
    expect(shareErrorKey(refusal(409, 'page_restricted'))).toBe('page_restricted')
    expect(shareErrorKey(refusal(409, 'guest_share_limit'))).toBe('guest_share_limit')
    expect(shareErrorKey(refusal(400))).toBe('invalidExpiry')
    expect(shareErrorKey(refusal(403))).toBe('forbidden')
    expect(shareErrorKey(refusal(409, 'autre'))).toBe('generic')
  })

  it("garde un seul texte pour une adresse refusée à l'invitation", () => {
    expect(scopeErrorKey(refusal(409, 'guest_email_refused'))).toBe('guest_email_refused')
    expect(scopeErrorKey(refusal(409, 'guest_limit'))).toBe('guest_limit')
    expect(scopeErrorKey(new Error('panne'))).toBe('generic')
  })
})
