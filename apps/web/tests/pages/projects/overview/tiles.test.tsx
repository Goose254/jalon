import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DueTile } from '@/pages/projects/overview/DueTile'
import { SprintTile } from '@/pages/projects/overview/SprintTile'
import { StatusTile } from '@/pages/projects/overview/StatusTile'
import { VersionTile } from '@/pages/projects/overview/VersionTile'
import { WorkloadTile } from '@/pages/projects/overview/WorkloadTile'
import type { ProjectOverview } from '@/types/overview/projectOverview.types'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const TOTALS = { issues: 12, points: 34, doneIssues: 7, donePoints: 19 }

const EMPTY: ProjectOverview = {
  today: '2026-12-10',
  sprintsEnabled: true,
  statuses: [
    { id: 's1', name: 'À faire', category: 'todo', count: 0 },
    { id: 's2', name: 'En cours', category: 'in_progress', count: 0 },
    { id: 's3', name: 'Terminé', category: 'done', count: 0 },
  ],
  categories: { todo: 0, in_progress: 0, done: 0 },
  sprint: null,
  due: { overdue: 0, soon: 0, issues: [] },
  stalled: { days: 14, before: '2026-11-26', count: 0, issues: [] },
  version: null,
  workload: { assignees: [], unassigned: 0, others: 0 },
}

const FULL: ProjectOverview = {
  ...EMPTY,
  statuses: [
    { id: 's1', name: 'À faire', category: 'todo', count: 1 },
    { id: 's2', name: 'En cours', category: 'in_progress', count: 1 },
    { id: 's3', name: 'Terminé', category: 'done', count: 1 },
  ],
  categories: { todo: 1, in_progress: 1, done: 1 },
  sprint: {
    id: 'sp',
    name: 'Sprint 7',
    startDate: '2026-12-01',
    endDate: '2026-12-14',
    daysLeft: 4,
    totals: TOTALS,
  },
  due: {
    overdue: 1,
    soon: 0,
    issues: [
      {
        id: 'i3',
        key: 'ALP-3',
        number: 3,
        title: 'Documentation',
        dueDate: '2026-12-02',
        overdue: true,
        status: { id: 's1', name: 'À faire', category: 'todo' },
      },
    ],
  },
  version: { id: 'v2', name: '2.0', releaseDate: null, totals: TOTALS },
  workload: {
    assignees: [{ assignee: { id: 'u1', displayName: 'Ada Admin' }, count: 5 }],
    unassigned: 2,
    others: 3,
  },
}

describe('tuile des statuts', () => {
  it('écrit les parts par catégorie, qui font 100, et mène à la liste de chaque statut', () => {
    renderWithProviders(
      <StatusTile
        projectId="p1"
        overview={FULL}
        canCreate
      />,
    )

    expect(screen.getByRole('heading', { level: 2, name: 'Tickets par statut' })).toBeVisible()
    expect(screen.getByText('3 tickets actifs')).toBeInTheDocument()
    expect(screen.getByText('1 (34 %)')).toBeInTheDocument()
    expect(screen.getAllByText('1 (33 %)')).toHaveLength(2)
    expect(
      screen.getByRole('link', { name: 'En cours : 1 ticket, voir la liste' }),
    ).toHaveAttribute('href', '/projets/p1/tickets?status=s2&subtasks=true')
    expect(screen.getByRole('link', { name: 'Voir tous les tickets' })).toBeInTheDocument()
  })

  it('vide, propose la création seulement à qui peut créer', () => {
    const { unmount } = renderWithProviders(
      <StatusTile
        projectId="p1"
        overview={EMPTY}
        canCreate
      />,
    )
    expect(screen.getByText(/Aucun ticket actif/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Créer un ticket' })).toHaveAttribute(
      'href',
      '/projets/p1/tickets?creer=1',
    )
    expect(screen.queryByRole('link', { name: 'Voir tous les tickets' })).toBeNull()
    unmount()

    renderWithProviders(
      <StatusTile
        projectId="p1"
        overview={EMPTY}
        canCreate={false}
      />,
    )
    expect(screen.queryByRole('link')).toBeNull()
  })
})

describe('tuile du sprint', () => {
  it('dit les dates, les jours restants et l’avancement, et mène au tableau', () => {
    renderWithProviders(
      <SprintTile
        projectId="p1"
        overview={FULL}
      />,
    )

    expect(screen.getByText('Sprint 7')).toBeInTheDocument()
    expect(screen.getByText('4 jours restants')).toBeInTheDocument()
    expect(screen.getByText('7 tickets terminés sur 12')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '7')
    expect(screen.getByRole('link', { name: 'Ouvrir le tableau du sprint' })).toHaveAttribute(
      'href',
      '/projets/p1/tableau',
    )
  })

  it('sans sprint actif, mène au backlog', () => {
    renderWithProviders(
      <SprintTile
        projectId="p1"
        overview={EMPTY}
      />,
    )

    expect(screen.getByText(/Aucun sprint en cours/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Aller au backlog' })).toHaveAttribute(
      'href',
      '/projets/p1/backlog',
    )
  })
})

describe('tuile des échéances', () => {
  it('fait des comptes des liens, sauf quand ils sont nuls, et liste les tickets', () => {
    renderWithProviders(
      <DueTile
        projectId="p1"
        overview={FULL}
      />,
    )

    expect(screen.getByRole('link', { name: '1 ticket en retard, voir la liste' })).toHaveAttribute(
      'href',
      '/projets/p1/tickets?category=todo&category=in_progress&dueBefore=2026-12-09&sort=dueDate&order=asc&subtasks=true',
    )
    expect(screen.queryByRole('link', { name: /échéance d'ici/ })).toBeNull()
    const list = screen.getByRole('list', { name: 'Prochaines échéances' })
    expect(within(list).getByRole('link')).toHaveAttribute('href', '/projets/p1/tickets/3')
    expect(within(list).getByText(/En retard depuis le/)).toBeInTheDocument()
  })

  it('sans échéance, dit comment en suivre une', () => {
    renderWithProviders(
      <DueTile
        projectId="p1"
        overview={EMPTY}
      />,
    )

    expect(screen.getByText(/Posez une échéance sur un ticket/)).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })
})

describe('tuile de la version', () => {
  it('dit la date ou son absence et mène à la version', () => {
    renderWithProviders(
      <VersionTile
        projectId="p1"
        overview={FULL}
      />,
    )

    expect(screen.getByText('Sans date de livraison')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ouvrir la version 2.0' })).toHaveAttribute(
      'href',
      '/projets/p1/versions/v2',
    )
  })

  it('sans version, mène aux versions', () => {
    renderWithProviders(
      <VersionTile
        projectId="p1"
        overview={EMPTY}
      />,
    )

    expect(screen.getByText(/Aucune version à livrer/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Aller aux versions' })).toHaveAttribute(
      'href',
      '/projets/p1/versions',
    )
  })
})

describe('tuile de la charge', () => {
  it('classe les responsables, puis les non assignés et les autres, chiffres écrits', () => {
    renderWithProviders(
      <WorkloadTile
        projectId="p1"
        overview={FULL}
      />,
    )

    const rows = within(
      screen.getByRole('list', { name: 'Tickets non terminés par responsable' }),
    ).getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      'AAAda Admin5 tickets',
      'Non assigné2 tickets',
      'Autres responsables3 tickets',
    ])
    expect(
      screen.getByRole('link', { name: 'Ada Admin : 5 tickets non terminés, voir la liste' }),
    ).toHaveAttribute(
      'href',
      '/projets/p1/tickets?assignee=u1&category=todo&category=in_progress&subtasks=true',
    )
    expect(
      screen.getByRole('link', { name: 'Non assigné : 2 tickets non terminés, voir la liste' }),
    ).toHaveAttribute(
      'href',
      '/projets/p1/tickets?assignee=none&category=todo&category=in_progress&subtasks=true',
    )
    expect(screen.queryByRole('link', { name: /Autres/ })).toBeNull()
  })

  it('sans ticket non terminé, le dit', () => {
    renderWithProviders(
      <WorkloadTile
        projectId="p1"
        overview={EMPTY}
      />,
    )

    expect(screen.getByText(/Aucun ticket non terminé/)).toBeInTheDocument()
  })
})
