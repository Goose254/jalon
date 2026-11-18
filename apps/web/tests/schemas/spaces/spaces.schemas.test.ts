import { describe, expect, it } from 'vitest'

import {
  parsePageNotificationPage,
  parseReferences,
  parseRestrictions,
  parseSpaces,
  parseVersionPage,
} from '@/schemas/spaces/spaces.schemas'

describe('schémas des documents', () => {
  it('lit les espaces, base de connaissances comprise', () => {
    const [space] = parseSpaces({
      spaces: [
        {
          id: 's1',
          key: 'WIKI',
          name: 'Guide',
          description: '',
          projectId: null,
          archivedAt: null,
          createdAt: '2026-10-01T09:00:00.000Z',
          permissions: ['page.read'],
        },
      ],
    })

    expect(space?.projectId).toBeNull()
    expect(space?.permissions).toEqual(['page.read'])
  })

  it('refuse un espace sans clé', () => {
    expect(() => parseSpaces({ spaces: [{ id: 's1' }] })).toThrow()
  })

  it('lit les restrictions : liste propre nulle, héritage nommé', () => {
    const restrictions = parseRestrictions({
      view: { own: null, inheritedFrom: [{ id: 'p', title: 'Parent' }] },
      edit: { own: [{ type: 'user', id: 'u', name: 'Ada', active: false }], inheritedFrom: [] },
    })

    expect(restrictions.view.own).toBeNull()
    expect(restrictions.view.inheritedFrom[0]?.title).toBe('Parent')
    expect(restrictions.edit.own?.[0]?.active).toBe(false)
  })

  it('lit les versions avec leur origine', () => {
    const page = parseVersionPage({
      versions: [
        {
          id: 'v1',
          sequence: 3,
          label: null,
          origin: 'restore',
          author: null,
          contributors: [],
          createdAt: '2026-10-01T09:00:00.000Z',
        },
      ],
      nextCursor: null,
    })

    expect(page.versions[0]?.origin).toBe('restore')
  })

  it('lit les références de page et de ticket', () => {
    const items = parseReferences(
      {
        items: [
          { kind: 'page', id: 'p', title: 'T', spaceId: 's', spaceKey: 'WIKI' },
          { kind: 'issue', id: 'i', key: 'A-1', title: 'T', projectId: 'pr', number: 1 },
        ],
      },
      'items',
    )

    expect(items.map((item) => item.kind)).toEqual(['page', 'issue'])
  })

  it('lit les mentions de page avec leur compteur', () => {
    const page = parsePageNotificationPage({
      notifications: [
        {
          id: 'n',
          kind: 'mentioned',
          page: { id: 'p', title: 'T', spaceId: 's', spaceKey: 'WIKI' },
          actor: null,
          createdAt: '2026-10-01T09:00:00.000Z',
          read: false,
        },
      ],
      nextCursor: null,
      unreadCount: 1,
    })

    expect(page.unreadCount).toBe(1)
  })
})
