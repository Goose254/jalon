import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { StalledTile } from '@/pages/projects/overview/StalledTile'
import type { ProjectOverview } from '@/types/overview/projectOverview.types'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const EMPTY: ProjectOverview = {
  today: '2026-12-10',
  sprintsEnabled: false,
  statuses: [],
  categories: { todo: 0, in_progress: 0, done: 0 },
  sprint: null,
  due: { overdue: 0, soon: 0, issues: [] },
  stalled: { days: 14, before: '2026-11-26', count: 0, issues: [] },
  version: null,
  workload: { assignees: [], unassigned: 0, others: 0 },
}

const issue = (number: number, title: string) => ({
  id: `i${number}`,
  key: `ALP-${number}`,
  number,
  title,
  updatedAt: '2026-11-02T10:00:00.000Z',
  status: { id: 's2', name: 'En cours', category: 'in_progress' as const },
  assignee: null,
})

describe('tuile des tickets sans changement', () => {
  it('écrit le compte, mène à la liste filtrée et liste les plus anciens', () => {
    renderWithProviders(
      <StalledTile
        projectId="p1"
        overview={{
          ...EMPTY,
          stalled: {
            days: 14,
            before: '2026-11-26',
            count: 3,
            issues: [issue(4, 'Migration'), issue(7, 'Export')],
          },
        }}
      />,
    )

    const href =
      '/projets/p1/tickets?category=in_progress&updatedBefore=2026-11-26&sort=updated&order=asc&subtasks=true'
    expect(screen.getByRole('heading', { level: 2, name: 'Sans changement' })).toBeVisible()
    expect(
      screen.getByRole('link', { name: '3 tickets en cours sans changement depuis 14 jours' }),
    ).toHaveAttribute('href', href)
    expect(screen.getByRole('link', { name: 'Voir la liste' })).toHaveAttribute('href', href)
    const list = screen.getByRole('list', { name: 'Les plus anciens sans changement' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(within(list).getByRole('link', { name: /ALP-4/ })).toHaveAttribute(
      'href',
      '/projets/p1/tickets/4',
    )
    expect(within(list).getAllByText(/Dernier changement le/)).toHaveLength(2)
  })

  it('au singulier pour un seul ticket', () => {
    renderWithProviders(
      <StalledTile
        projectId="p1"
        overview={{
          ...EMPTY,
          stalled: { days: 14, before: '2026-11-26', count: 1, issues: [issue(4, 'Migration')] },
        }}
      />,
    )

    expect(
      screen.getByRole('link', { name: '1 ticket en cours sans changement depuis 14 jours' }),
    ).toBeVisible()
  })

  it('sans ticket stagnant, le dit et ne propose aucun lien', () => {
    renderWithProviders(
      <StalledTile
        projectId="p1"
        overview={EMPTY}
      />,
    )

    expect(screen.getByText('Aucun ticket en cours ne stagne.')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })
})
