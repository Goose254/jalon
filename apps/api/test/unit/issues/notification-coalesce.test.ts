import { describe, expect, it } from 'vitest'

import { coalescePlan } from '../../../src/issues/notification-coalesce.js'
import type { NotificationPlan } from '../../../src/notifications/notification.types.js'

const plan = (...ids: string[]): NotificationPlan => ({
  recipients: ids.map((userId) => ({
    userId,
    kind: 'assigned' as const,
    inApp: true,
    email: 'none' as const,
  })),
})

describe('notifications d un lot', () => {
  it('un compte déjà prévenu n est plus dans le plan des tickets suivants', () => {
    const seen = new Set<string>()

    expect(coalescePlan(plan('a', 'b'), seen).recipients.map((entry) => entry.userId)).toEqual([
      'a',
      'b',
    ])
    expect(coalescePlan(plan('a', 'c'), seen).recipients.map((entry) => entry.userId)).toEqual([
      'c',
    ])
    expect(coalescePlan(plan('a'), seen).recipients).toEqual([])
    expect([...seen].sort()).toEqual(['a', 'b', 'c'])
  })

  it('sans lot, le plan reste tel quel', () => {
    const own = plan('a')

    expect(coalescePlan(own, undefined)).toBe(own)
  })
})
