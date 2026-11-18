import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { EventBadges } from '@/pages/projects/settings/webhooks/EventBadges'
import { WebhookStateCell } from '@/pages/projects/settings/webhooks/WebhookStateCell'
import type { Webhook } from '@/types/integrations/webhooks.types'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const WEBHOOK: Webhook = {
  id: 'w',
  name: 'Pont',
  url: 'https://hooks.example.com/x',
  events: ['issue.created'],
  enabled: true,
  disabledReason: null,
  disabledAt: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
}

describe('WebhookStateCell', () => {
  it('distingue actif, désactivé à la main et désactivé automatiquement', () => {
    const { unmount } = renderWithProviders(<WebhookStateCell webhook={WEBHOOK} />)
    expect(screen.getByText('Actif')).toBeInTheDocument()
    unmount()

    renderWithProviders(<WebhookStateCell webhook={{ ...WEBHOOK, enabled: false }} />)
    expect(screen.getByText('Désactivé')).toBeInTheDocument()
    expect(screen.queryByText('Désactivé automatiquement')).not.toBeInTheDocument()
  })

  it.each([
    ['consecutive_failures', 'Désactivé après des échecs répétés'],
    ['destination_removed', 'Destination retirée de la liste autorisée'],
  ] as const)('dit le motif %s en toutes lettres avec la date', (reason, text) => {
    renderWithProviders(
      <WebhookStateCell
        webhook={{
          ...WEBHOOK,
          enabled: false,
          disabledReason: reason,
          disabledAt: '2026-11-10T08:00:00.000Z',
        }}
      />,
    )

    expect(screen.getByText('Désactivé automatiquement')).toBeInTheDocument()
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.getByText(/depuis le 10\/11\/2026/)).toBeInTheDocument()
  })
})

describe('EventBadges', () => {
  it('montre trois pastilles puis un compteur dont le titre liste le reste', () => {
    renderWithProviders(
      <EventBadges
        events={[
          'issue.created',
          'issue.updated',
          'issue.transitioned',
          'issue.commented',
          'page.created',
        ]}
      />,
    )

    expect(screen.getByText('Ticket créé')).toBeInTheDocument()
    expect(screen.getByText('Statut changé')).toBeInTheDocument()
    expect(screen.queryByText('Ticket commenté')).not.toBeInTheDocument()
    expect(screen.getByText('+ 2').closest('[title]')).toHaveAttribute(
      'title',
      'Ticket commenté, Page créée',
    )
  })

  it("ne montre pas de compteur jusqu'à trois événements", () => {
    renderWithProviders(
      <EventBadges events={['issue.created', 'page.created', 'version.released']} />,
    )

    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument()
  })
})
