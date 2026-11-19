import { describe, expect, it } from 'vitest'

import { maskedToken } from '@/pages/admin/serviceAccounts/tokens.utils'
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

describe('maskedToken', () => {
  it('montre le préfixe et les quatre derniers caractères', () => {
    expect(maskedToken(token({}))).toBe('jln_••••9fKq')
  })
})
