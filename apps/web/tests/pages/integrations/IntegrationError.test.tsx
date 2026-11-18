import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { IntegrationError } from '@/pages/integrations/IntegrationError'
import { ApiClientError } from '@/services/api/client'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('IntegrationError', () => {
  it('explique un motif nommé en alerte', () => {
    renderWithProviders(
      <IntegrationError error={new ApiClientError(400, 'x', { reason: 'host_not_allowed' })} />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent(
      /n'est pas dans la liste des destinations autorisées/,
    )
  })

  it('donne la limite de webhooks du catalogue partagé', () => {
    renderWithProviders(
      <IntegrationError error={new ApiClientError(409, 'x', { reason: 'webhook_limit' })} />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('(20)')
  })

  it("n'affiche jamais le message ni le corps du serveur", () => {
    renderWithProviders(
      <IntegrationError
        error={new ApiClientError(500, 'whsec_secret', { message: 'whsec_secret' })}
      />,
    )

    expect(screen.getByRole('alert')).not.toHaveTextContent('whsec_')
    expect(screen.getByRole('alert')).toHaveTextContent("L'action a échoué")
  })

  it("préfère le texte propre à l'action pour un refus de droits", () => {
    renderWithProviders(
      <IntegrationError
        error={new ApiClientError(403, 'x', null)}
        forbidden="Texte propre"
      />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('Texte propre')
  })
})
