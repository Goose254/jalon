import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { SprintBanner } from '@/pages/projects/board/SprintBanner'
import { board, sprint } from '@tests/utils/planningFixtures'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('SprintBanner', () => {
  it('ne montre rien sans sprints', () => {
    renderWithProviders(
      <SprintBanner
        board={board([])}
        projectId="p1"
        canManage
      />,
    )

    expect(screen.queryByRole('group')).toBeNull()
    expect(screen.queryByText(/Aucun sprint/)).toBeNull()
  })

  it('nomme le sprint actif, ses dates et son avancement', () => {
    const active = {
      ...sprint('s1', 'active'),
      startDate: '2026-11-09',
      endDate: '2026-11-20',
      totals: { issues: 4, points: 10, doneIssues: 1, donePoints: 3 },
    }
    renderWithProviders(
      <SprintBanner
        board={{ ...board([]), sprintsEnabled: true, sprint: active }}
        projectId="p1"
        canManage={false}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Sprint s1' })).toBeInTheDocument()
    expect(screen.getByText('du 9 novembre 2026 au 20 novembre 2026')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Avancement du sprint' })).toHaveAttribute(
      'aria-valuenow',
      '25',
    )
    expect(screen.getByText('1 terminé sur 4')).toBeInTheDocument()
  })

  it('sans sprint actif, renvoie au backlog pour qui gère les sprints', () => {
    renderWithProviders(
      <SprintBanner
        board={{ ...board([]), sprintsEnabled: true }}
        projectId="p1"
        canManage
      />,
    )

    expect(screen.getByText(/Aucun sprint n'est actif/)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Planifier un sprint dans le backlog' }),
    ).toHaveAttribute('href', '/projets/p1/backlog')
  })

  it('ne propose pas le lien à qui ne gère pas les sprints', () => {
    renderWithProviders(
      <SprintBanner
        board={{ ...board([]), sprintsEnabled: true }}
        projectId="p1"
        canManage={false}
      />,
    )

    expect(screen.getByText(/Aucun sprint n'est actif/)).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })
})
