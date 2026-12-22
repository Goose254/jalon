import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { NotificationItem } from '@/components/ui/organisms/layouts/shell/notifications/NotificationItem'
import type { AppNotification } from '@/types/notifications/notifications.types'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const notification = (over: Partial<AppNotification>): AppNotification => ({
  id: 'n1',
  kind: 'status_changed',
  issue: { key: 'ALP-2', title: 'Page de connexion', projectId: 'p1', number: 2 },
  actor: null,
  createdAt: '2026-11-17T08:00:00.000Z',
  read: false,
  ...over,
})

describe('NotificationItem', () => {
  it('annonce un changement de statut sans auteur comme automatique, sans compte supprimé', () => {
    renderWithProviders(
      <ul>
        <NotificationItem
          notification={notification({})}
          onOpen={vi.fn()}
        />
      </ul>,
    )

    expect(screen.getByText('Le statut de ALP-2 a changé automatiquement')).toBeInTheDocument()
    expect(screen.queryByText(/compte supprimé/)).toBeNull()
  })

  it('dit quelle merge request a déplacé le ticket, avec la marque GitLab', () => {
    const { container } = renderWithProviders(
      <ul>
        <NotificationItem
          notification={notification({
            source: {
              system: 'gitlab',
              toStatus: 'En revue',
              mergeRequest: { iid: 12, title: 'Page de connexion', repository: 'equipe/portail' },
            },
          })}
          onOpen={vi.fn()}
        />
      </ul>,
    )

    expect(
      screen.getByText('Déplacé vers En revue par la merge request !12 (equipe/portail)'),
    ).toBeInTheDocument()
    expect(container.querySelector('svg')).not.toBeNull()
    expect(screen.queryByText(/changé automatiquement/)).toBeNull()
  })

  it('nomme la règle d automatisation qui assigne ou prévient', () => {
    const source = { system: 'automation' as const, rule: { id: 'r1', name: 'Prévenir' } }
    renderWithProviders(
      <ul>
        <NotificationItem
          notification={notification({ kind: 'automation', source })}
          onOpen={vi.fn()}
        />
        <NotificationItem
          notification={notification({ id: 'n2', kind: 'assigned', source })}
          onOpen={vi.fn()}
        />
      </ul>,
    )

    expect(screen.getByText('La règle « Prévenir » vous signale ALP-2')).toBeInTheDocument()
    expect(
      screen.getByText('La règle « Prévenir » vous a assigné le ticket ALP-2'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/compte supprimé/)).toBeNull()
  })

  it('nomme la récurrence qui a créé le ticket assigné', () => {
    const source = { system: 'recurrence' as const, recurrence: { id: 'r1', name: 'Sauvegarde' } }
    renderWithProviders(
      <ul>
        <NotificationItem
          notification={notification({ kind: 'assigned', source })}
          onOpen={vi.fn()}
        />
      </ul>,
    )

    expect(
      screen.getByText('La récurrence « Sauvegarde » vous a assigné le ticket ALP-2'),
    ).toBeInTheDocument()
  })

  it("nomme l'auteur quand il existe, et garde « compte supprimé » pour les autres natures", () => {
    renderWithProviders(
      <ul>
        <NotificationItem
          notification={notification({ actor: { id: 'u2', displayName: 'Sam Durand' } })}
          onOpen={vi.fn()}
        />
        <NotificationItem
          notification={notification({ id: 'n2', kind: 'comment' })}
          onOpen={vi.fn()}
        />
      </ul>,
    )

    expect(screen.getByText('Sam Durand a changé le statut de ALP-2')).toBeInTheDocument()
    expect(screen.getByText('Un compte supprimé a commenté ALP-2')).toBeInTheDocument()
  })

  it("marque d'une mention « Application » l'auteur qui est un compte de service, et d'aucune une personne", () => {
    renderWithProviders(
      <ul>
        <NotificationItem
          notification={notification({
            kind: 'comment',
            actor: { id: 'u3', displayName: 'Robot de livraison', kind: 'service_account' },
          })}
          onOpen={vi.fn()}
        />
        <NotificationItem
          notification={notification({
            id: 'n2',
            kind: 'comment',
            actor: { id: 'u2', displayName: 'Sam Durand', kind: 'person' },
          })}
          onOpen={vi.fn()}
        />
      </ul>,
    )

    expect(screen.getAllByText('Application')).toHaveLength(1)
  })
})
