import { describe, expect, it } from 'vitest'

import {
  backoffMs,
  isRetryableStatus,
  retryAfterMs,
  retryDelayMs,
} from '../../../src/webhooks/delivery-policy.js'

const NOW = new Date('2027-01-01T00:00:00Z')

describe('règles de nouvel essai des livraisons', () => {
  it('le délai double à chaque échec et plafonne', () => {
    expect(backoffMs(2)).toBe(2 * backoffMs(1))
    expect(backoffMs(3)).toBe(4 * backoffMs(1))
    expect(backoffMs(40)).toBe(backoffMs(20))
  })

  it('Retry-After en secondes ou en date HTTP, borné à une heure', () => {
    expect(retryAfterMs('120', NOW)).toBe(120_000)
    expect(retryAfterMs('999999', NOW)).toBe(3_600_000)
    expect(retryAfterMs('Fri, 01 Jan 2027 00:05:00 GMT', NOW)).toBe(300_000)
    expect(retryAfterMs('Thu, 31 Dec 2026 00:00:00 GMT', NOW)).toBe(0)
    expect(retryAfterMs('bientôt', NOW)).toBeNull()
    expect(retryAfterMs(null, NOW)).toBeNull()
  })

  it('le prochain essai attend le plus long du délai croissant et de Retry-After', () => {
    expect(retryDelayMs(1, '1', NOW)).toBe(backoffMs(1))
    expect(retryDelayMs(1, '600', NOW)).toBe(600_000)
    expect(retryDelayMs(1, null, NOW)).toBe(backoffMs(1))
  })

  it('seuls 408, 429 et les erreurs du serveur invitent à réessayer', () => {
    expect([408, 429, 500, 502, 503, 504].every(isRetryableStatus)).toBe(true)
    expect([301, 302, 400, 401, 403, 404, 410, 422].some(isRetryableStatus)).toBe(false)
  })
})
