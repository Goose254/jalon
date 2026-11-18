import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { GitlabError } from '@/pages/gitlab/shared/GitlabError'
import { ApiClientError } from '@/services/api/client'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('GitlabError', () => {
  it('explique un motif nommé en alerte', () => {
    renderWithProviders(
      <GitlabError error={new ApiClientError(409, 'x', { reason: 'hook_refused' })} />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent(/refusé de créer le webhook/)
  })

  it("n'affiche jamais le message ni le corps du serveur", () => {
    renderWithProviders(
      <GitlabError
        error={new ApiClientError(502, 'glpat-secret-0042', { message: 'glpat-secret-0042' })}
      />,
    )

    expect(screen.getByRole('alert')).not.toHaveTextContent('glpat')
    expect(screen.getByRole('alert')).toHaveTextContent("L'action a échoué")
  })

  it('distingue droits retirés, élément disparu et limite de débit', () => {
    const { unmount } = renderWithProviders(
      <GitlabError error={new ApiClientError(403, 'x', null)} />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent(/plus le droit/)
    unmount()

    const second = renderWithProviders(<GitlabError error={new ApiClientError(404, 'x', null)} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/n'existe plus/)
    second.unmount()

    renderWithProviders(<GitlabError error={new ApiClientError(429, 'x', null)} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/Trop de demandes/)
  })
})
