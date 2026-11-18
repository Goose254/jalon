import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { TokenCell } from '@/pages/admin/integrations/TokenCell'
import { CONNECTION } from '@tests/utils/gitlabFixtures'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const IN_TEN_DAYS = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString()

describe('TokenCell', () => {
  it('montre les quatre derniers caractères, le masque restant décoratif', () => {
    const { container } = renderWithProviders(<TokenCell connection={CONNECTION} />)

    expect(screen.getByText('x4Kq')).toBeInTheDocument()
    expect(screen.getByText('Jeton se terminant par')).toBeInTheDocument()
    expect(container.querySelector('[aria-hidden="true"]')).toBeEmptyDOMElement()
    expect(container).not.toHaveTextContent('glpat')
  })

  it("annonce une expiration proche d'une pastille d'alerte", () => {
    renderWithProviders(<TokenCell connection={{ ...CONNECTION, tokenExpiresAt: IN_TEN_DAYS }} />)

    expect(screen.getByText('Expire dans 10 jours')).toBeInTheDocument()
  })

  it('dit un jeton expiré, et un jeton sans date', () => {
    const { unmount } = renderWithProviders(
      <TokenCell connection={{ ...CONNECTION, tokenExpiresAt: '2020-01-01T00:00:00.000Z' }} />,
    )
    expect(screen.getByText('Expiré')).toBeInTheDocument()
    unmount()

    renderWithProviders(<TokenCell connection={{ ...CONNECTION, tokenExpiresAt: null }} />)
    expect(screen.getByText('Sans expiration connue')).toBeInTheDocument()
  })
})
