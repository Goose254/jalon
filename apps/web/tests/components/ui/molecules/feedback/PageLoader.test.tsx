import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PageLoader } from '@/components/ui/molecules/feedback/PageLoader'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('PageLoader', () => {
  it("annonce le chargement aux lecteurs d'écran", () => {
    renderWithProviders(<PageLoader />)

    expect(screen.getByRole('status')).toHaveTextContent('Chargement en cours')
  })
})
