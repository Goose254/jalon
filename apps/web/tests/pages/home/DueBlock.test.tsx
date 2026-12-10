import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DueBlock } from '@/pages/home/DueBlock'
import { homeIssue } from '@tests/utils/homeFixtures'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('bloc des échéances', () => {
  it('dit le retard en texte, donne le total et mène à « Mes tickets » filtrée sur la même fenêtre', () => {
    renderWithProviders(
      <DueBlock
        due={{
          total: 10,
          until: '2026-12-17',
          issues: [
            homeIssue(1, { dueDate: '2026-12-01', overdue: true }),
            homeIssue(2, { dueDate: '2026-12-12' }),
          ],
        }}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Échéances' })).toBeInTheDocument()
    expect(screen.getByText('10')).toBeInTheDocument()
    expect(screen.getByText(/^En retard : /)).toBeInTheDocument()
    expect(screen.getByText(/^Échéance : /)).toBeInTheDocument()
    expect(screen.getByText(/8 tickets de plus/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voir dans Mes tickets' })).toHaveAttribute(
      'href',
      '/mes-tickets?dueBefore=2026-12-17&sort=dueDate&order=asc',
    )
  })

  it("dit quoi attendre quand rien n'est proche, et attend l'enregistrement d'un bloc tout juste ajouté", () => {
    const { unmount } = renderWithProviders(
      <DueBlock due={{ total: 0, until: '2026-12-17', issues: [] }} />,
    )
    expect(screen.getByText('Aucune échéance proche.')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    unmount()

    renderWithProviders(<DueBlock due={null} />)
    expect(screen.getByText("Le contenu s'affiche après l'enregistrement.")).toBeInTheDocument()
  })
})
