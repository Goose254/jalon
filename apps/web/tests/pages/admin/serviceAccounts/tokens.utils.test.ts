import { describe, expect, it } from 'vitest'

import { lastUse, maskedToken, soonestExpiry } from '@/pages/admin/serviceAccounts/tokens.utils'
import type { ApiToken } from '@/types/integrations/serviceAccounts.types'

const token = (over: Partial<ApiToken>): ApiToken => ({
  id: 't',
  name: 'jeton',
  prefix: 'jln_',
  lastFour: '9fKq',
  expiresAt: '2027-01-01T00:00:00.000Z',
  narrowing: null,
  state: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  revokedAt: null,
  lastUsedAt: null,
  lastUsedIp: null,
  ...over,
})

describe('soonestExpiry', () => {
  it('prend le jeton actif qui expire le premier', () => {
    const first = token({ id: 'a', expiresAt: '2026-12-01T00:00:00.000Z' })
    const later = token({ id: 'b', expiresAt: '2027-06-01T00:00:00.000Z' })

    expect(soonestExpiry([later, first])?.id).toBe('a')
  })

  it('ignore les jetons révoqués', () => {
    const revoked = token({ id: 'r', state: 'revoked', expiresAt: '2026-01-01T00:00:00.000Z' })
    const active = token({ id: 'a' })

    expect(soonestExpiry([revoked, active])?.id).toBe('a')
  })

  it('sans jeton actif, retient le dernier jeton expiré', () => {
    const old = token({ id: 'o', state: 'expired', expiresAt: '2026-01-01T00:00:00.000Z' })
    const recent = token({ id: 'n', state: 'expired', expiresAt: '2026-03-01T00:00:00.000Z' })

    expect(soonestExpiry([old, recent])?.id).toBe('n')
  })

  it('renvoie nul sans jeton utile', () => {
    expect(soonestExpiry([])).toBeNull()
    expect(soonestExpiry([token({ state: 'revoked' })])).toBeNull()
  })
})

describe('lastUse', () => {
  it('prend la date la plus récente, ou nul', () => {
    expect(
      lastUse([
        token({ lastUsedAt: '2026-11-01T00:00:00.000Z' }),
        token({ lastUsedAt: '2026-11-10T00:00:00.000Z' }),
        token({}),
      ]),
    ).toBe('2026-11-10T00:00:00.000Z')
    expect(lastUse([token({})])).toBeNull()
  })
})

describe('maskedToken', () => {
  it('montre le préfixe et les quatre derniers caractères', () => {
    expect(maskedToken(token({}))).toBe('jln_••••9fKq')
  })
})
