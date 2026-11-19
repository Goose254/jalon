import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { PageNotificationItem } from '@/components/ui/organisms/layouts/shell/notifications/PageNotificationItem'
import type { PageNotification } from '@/types/spaces/spaces.types'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const notification = (over: Partial<PageNotification>): PageNotification => ({
  id: 'n1',
  kind: 'mentioned',
  page: { id: 'p1', title: 'Guide', spaceId: 's1', spaceKey: 'WIKI' },
  actor: { id: 'u1', displayName: 'Sam Durand', kind: 'person' },
  createdAt: '2026-11-17T08:00:00.000Z',
  read: false,
  ...over,
})

describe('PageNotificationItem', () => {
  it("marque d'une mention « Application » l'auteur qui est un compte de service, et d'aucune une personne", () => {
    renderWithProviders(
      <ul>
        <PageNotificationItem
          notification={notification({
            actor: { id: 'u2', displayName: 'Robot de livraison', kind: 'service_account' },
          })}
          onOpen={vi.fn()}
        />
        <PageNotificationItem
          notification={notification({ id: 'n2' })}
          onOpen={vi.fn()}
        />
      </ul>,
    )

    expect(screen.getAllByText('Application')).toHaveLength(1)
  })
})
