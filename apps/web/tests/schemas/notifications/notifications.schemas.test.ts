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
    const channel = { inApp: true, email: false }
    const preferences = {
      kinds: {
        assigned: channel,
        mentioned: channel,
        comment: channel,
        status_changed: channel,
        page_mentioned: channel,
        automation: channel,
      },
      digest: true,
    }
    expect(parsePreferences(preferences)).toEqual(preferences)
    expect(() => parsePreferences({ emailOnAssignment: true, emailOnMention: false })).toThrow()
  })

  it("lit la nature de l'auteur d'une notification", () => {
    const page = parseNotificationPage({
      notifications: [
        {
          id: 'n1',
          kind: 'comment',
          issue: { key: 'ALP-1', title: 'Titre', projectId: 'p1', number: 1 },
          actor: { id: 'u1', displayName: 'Robot', kind: 'service_account' },
          createdAt: '2026-11-17T09:00:00.000Z',
          read: false,
        },
      ],
      nextCursor: null,
    })

    expect(page.notifications[0]?.actor?.kind).toBe('service_account')
  })

  it('lit la source d une notification automatique, absente des autres', () => {
    const base = {
      id: 'n1',
      kind: 'status_changed',
      issue: { key: 'ALP-1', title: 'Titre', projectId: 'p1', number: 1 },
      actor: null,
      createdAt: '2026-11-17T09:00:00.000Z',
      read: false,
    }
    const page = parseNotificationPage({
      notifications: [
        {
          ...base,
          source: {
            system: 'gitlab',
            toStatus: 'En cours',
            mergeRequest: { iid: 4, title: 'ALP-1', repository: 'equipe/portail' },
          },
        },
        { ...base, id: 'n2' },
        {
          ...base,
          id: 'n3',
          kind: 'automation',
          source: { system: 'automation', rule: { id: 'r1', name: 'Prévenir' } },
        },
        {
          ...base,
          id: 'n4',
          source: { system: 'recurrence', recurrence: { id: 'r2', name: 'Sauvegarde' } },
        },
      ],
      nextCursor: null,
    })

    expect(page.notifications[0]?.source).toMatchObject({ mergeRequest: { iid: 4 } })
    expect(page.notifications[1]?.source).toBeUndefined()
    expect(page.notifications[2]?.source).toEqual({
      system: 'automation',
      rule: { id: 'r1', name: 'Prévenir' },
    })
    expect(page.notifications[3]?.source).toEqual({
      system: 'recurrence',
      recurrence: { id: 'r2', name: 'Sauvegarde' },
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
