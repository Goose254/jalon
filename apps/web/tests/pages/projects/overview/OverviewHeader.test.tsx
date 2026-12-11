import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { OverviewHeader } from '@/pages/projects/overview/OverviewHeader'
import type { Project } from '@/types/projects/projects.types'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const project = (description: string): Project => ({
  id: 'p1',
  key: 'ALP',
  name: 'Refonte du portail',
  description,
  category: null,
  lead: { id: 'u1', displayName: 'Ada Admin' },
  archivedAt: null,
  createdAt: '2026-04-02T09:00:00.000Z',
  sprintsEnabled: false,
  timeTrackingEnabled: false,
  entryTab: 'board',
  permissions: ['project.read'],
})

describe("en-tête de l'aperçu", () => {
  it('condense les faits du projet', () => {
    renderWithProviders(
      <OverviewHeader
        project={project('Reprise du portail.')}
        members={5}
      />,
    )

    expect(screen.getByText('Ada Admin')).toBeInTheDocument()
    expect(screen.getByText('Sans catégorie')).toBeInTheDocument()
    expect(screen.getByText('5 accès accordés')).toBeInTheDocument()
    expect(screen.getByText('Reprise du portail.')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('replie une longue description et la déplie sur demande', async () => {
    renderWithProviders(
      <OverviewHeader
        project={project('Un long texte. '.repeat(30))}
        members={null}
      />,
    )

    expect(screen.getByText('Indisponible')).toBeInTheDocument()
    const more = screen.getByRole('button', { name: 'Afficher plus' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText(/Un long texte/)).toHaveAttribute('data-clamped')
    await userEvent.click(more)
    expect(screen.getByRole('button', { name: 'Afficher moins' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(screen.getByText(/Un long texte/)).not.toHaveAttribute('data-clamped')
  })

  it('sans description, le dit', () => {
    renderWithProviders(
      <OverviewHeader
        project={project('  ')}
        members={2}
      />,
    )

    expect(screen.getByText("Ce projet n'a pas encore de description.")).toBeInTheDocument()
  })
})
