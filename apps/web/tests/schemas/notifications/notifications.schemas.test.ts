import { describe, expect, it } from 'vitest'

import {
  parseNotificationPage,
  parsePreferences,
  parseUnreadCount,
} from '@/schemas/notifications/notifications.schemas'

describe('notifications', () => {
  it('lit une page, le compteur et les préférences', () => {
    const page = parseNotificationPage({
      notifications: [
        {
          id: 'n1',
          kind: 'assigned',
          issue: { key: 'ALP-1', title: 'Titre', projectId: 'p1', number: 1 },
          actor: null,
          createdAt: '2026-11-17T09:00:00.000Z',
          read: false,
        },
      ],
      nextCursor: null,
    })

    expect(page.notifications[0]?.actor).toBeNull()
    expect(parseUnreadCount({ count: 3 })).toBe(3)
    expect(parsePreferences({ emailOnAssignment: true, emailOnMention: false })).toEqual({
      emailOnAssignment: true,
      emailOnMention: false,
    })
  })

  it('refuse une nature inconnue et un compteur négatif', () => {
    expect(() =>
      parseNotificationPage({
        notifications: [
          {
            id: 'n1',
            kind: 'other',
            issue: { key: 'A-1', title: 't', projectId: 'p', number: 1 },
            actor: null,
            createdAt: 'x',
            read: true,
          },
        ],
        nextCursor: null,
      }),
    ).toThrow()
    expect(() => parseUnreadCount({ count: -1 })).toThrow()
  })
})
