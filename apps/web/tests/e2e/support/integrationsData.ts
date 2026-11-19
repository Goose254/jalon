/** Identifiants fixes des comptes de service fictifs. */
export const ACCOUNT_IDS = {
  bot: '50000000-0000-4000-8000-000000000001',
  old: '50000000-0000-4000-8000-000000000002',
}

/** Identifiants fixes des webhooks fictifs. */
export const WEBHOOK_IDS = {
  live: '80000000-0000-4000-8000-000000000001',
  auto: '80000000-0000-4000-8000-000000000002',
  hand: '80000000-0000-4000-8000-000000000003',
}

/** Identifiants fixes des livraisons fictives. */
export const DELIVERY_IDS = {
  done: 'd0000000-0000-4000-8000-000000000001',
  dead: 'd0000000-0000-4000-8000-000000000002',
  pending: 'd0000000-0000-4000-8000-000000000003',
  skipped: 'd0000000-0000-4000-8000-000000000004',
}

/** Date relative à maintenant, en jours (négatif pour le passé), au format ISO. */
export const inDays = (days: number): string =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()

export type MockAccount = {
  id: string
  name: string
  description: string
  active: boolean
  createdAt: string
  createdBy: { id: string; displayName: string } | null
}

export type MockGrant = {
  id: string
  role: { id: string; slug: string; name: string; isSystem: boolean }
  scopeType: 'project' | 'space'
  project: { id: string; key: string; name: string } | null
  space: { id: string; key: string; name: string } | null
  grantedAt: string
  delegable: boolean
}

export type MockToken = {
  id: string
  name: string
  prefix: string
  lastFour: string
  expiresAt: string
  narrowing: { permissions?: string[]; projects?: string[]; spaces?: string[] } | null
  state: 'active' | 'revoked' | 'expired'
  createdAt: string
  revokedAt: string | null
  lastUsedAt: string | null
  lastUsedIp: string | null
}

export type MockWebhook = {
  id: string
  name: string
  url: string
  events: string[]
  enabled: boolean
  disabledReason: 'consecutive_failures' | 'destination_removed' | null
  disabledAt: string | null
  createdAt: string
  updatedAt: string
}

export type MockDelivery = {
  id: string
  webhookId: string
  event: string
  state: 'pending' | 'processing' | 'done' | 'dead' | 'skipped'
  attempts: number
  responseStatus: number | null
  durationMs: number | null
  error: string | null
  createdAt: string
  nextAttemptAt: string | null
  finishedAt: string | null
}

export const account = (
  id: string,
  name: string,
  over: Partial<MockAccount> = {},
): MockAccount => ({
  id,
  name,
  description: '',
  active: true,
  createdAt: '2026-09-01T09:00:00.000Z',
  createdBy: { id: '00000000-0000-4000-8000-000000000001', displayName: 'Ada Admin' },
  ...over,
})

export const grant = (
  id: string,
  slug: string,
  name: string,
  over: Partial<MockGrant> & { roleId?: string } = {},
): MockGrant => {
  const { roleId, ...rest } = over

  return {
    id,
    role: { id: roleId ?? `r-${slug}`, slug, name, isSystem: true },
    scopeType: rest.project === undefined ? 'space' : 'project',
    project: null,
    space: null,
    grantedAt: '2026-09-02T09:00:00.000Z',
    delegable: true,
    ...rest,
  }
}

export const token = (id: string, name: string, over: Partial<MockToken> = {}): MockToken => ({
  id,
  name,
  prefix: 'jln_',
  lastFour: '9fKq',
  expiresAt: inDays(90),
  narrowing: null,
  state: 'active',
  createdAt: '2026-09-03T09:00:00.000Z',
  revokedAt: null,
  lastUsedAt: null,
  lastUsedIp: null,
  ...over,
})

export const webhook = (
  id: string,
  name: string,
  url: string,
  over: Partial<MockWebhook> = {},
): MockWebhook => ({
  id,
  name,
  url,
  events: ['issue.created'],
  enabled: true,
  disabledReason: null,
  disabledAt: null,
  createdAt: '2026-10-05T09:00:00.000Z',
  updatedAt: '2026-10-05T09:00:00.000Z',
  ...over,
})

export const delivery = (
  id: string,
  event: string,
  state: MockDelivery['state'],
  over: Partial<MockDelivery> = {},
): MockDelivery => ({
  id,
  webhookId: WEBHOOK_IDS.live,
  event,
  state,
  attempts: 1,
  responseStatus: null,
  durationMs: null,
  error: null,
  createdAt: '2026-11-17T09:00:00.000Z',
  nextAttemptAt: null,
  finishedAt: null,
  ...over,
})
