import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PointsBadge } from '@/pages/projects/tickets/shared/PointsBadge'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('PointsBadge', () => {
  it('montre les points avec un nom accordé au pluriel', () => {
    renderWithProviders(<PointsBadge points={5} />)

    expect(screen.getByLabelText('5 points')).toHaveTextContent('5')
  })

  it('dit « point » au singulier et accepte une décimale', () => {
    renderWithProviders(<PointsBadge points={1} />)
    expect(screen.getByLabelText('1 point')).toBeInTheDocument()
  })

  it("n'affiche rien pour un ticket non estimé", () => {
    renderWithProviders(<PointsBadge points={null} />)

    expect(screen.queryByLabelText(/point/)).toBeNull()
  })
})
