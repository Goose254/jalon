import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { TimeReportTable } from '@/pages/projects/reports/TimeReportTable'
import type { TimeReport } from '@/types/time/time.types'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const report = (over: Partial<TimeReport>): TimeReport => ({
  from: '2026-11-30',
  to: '2026-12-06',
  group: 'person',
  scope: 'all',
  totalMinutes: 150,
  rows: [],
  ...over,
})

describe('tableau du rapport de temps', () => {
  it('par personne : nom, temps, sans colonne estimation', () => {
    renderWithProviders(
      <TimeReportTable
        projectId="p1"
        report={report({
          rows: [
            { key: 'u1', minutes: 120, person: { id: 'u1', displayName: 'Ada Admin' } },
            { key: 'none', minutes: 30, person: null },
          ],
        })}
      />,
    )

    const table = screen.getByRole('table')
    expect(within(table).getByText('Ada Admin')).toBeVisible()
    expect(within(table).getByText('Compte supprimé')).toBeVisible()
    expect(within(table).getByText('2 h')).toBeVisible()
    expect(within(table).queryByText('Estimation')).toBeNull()
  })

  it('par ticket : lien, estimation et dépassement écrit', () => {
    renderWithProviders(
      <TimeReportTable
        projectId="p1"
        report={report({
          group: 'ticket',
          rows: [
            {
              key: 'i1',
              minutes: 150,
              estimateMinutes: 120,
              ticket: { number: 4, key: 'ABC-4', title: 'Écran' },
            },
            {
              key: 'i2',
              minutes: 30,
              estimateMinutes: null,
              ticket: { number: 5, key: 'ABC-5', title: 'Menu' },
            },
          ],
        })}
      />,
    )

    expect(screen.getByRole('link', { name: 'ABC-4 Écran' })).toHaveAttribute(
      'href',
      '/projets/p1/tickets/4',
    )
    expect(screen.getByText('dépassée de 30 min')).toBeVisible()
    expect(screen.getByRole('columnheader', { name: 'Estimation' })).toBeVisible()
  })

  it('par epic et par semaine : « Sans epic » et le lundi de la semaine', () => {
    const { unmount } = renderWithProviders(
      <TimeReportTable
        projectId="p1"
        report={report({
          group: 'epic',
          rows: [{ key: 'none', minutes: 30, estimateMinutes: null, epic: null }],
        })}
      />,
    )
    expect(screen.getByText('Sans epic')).toBeVisible()
    unmount()

    renderWithProviders(
      <TimeReportTable
        projectId="p1"
        report={report({
          group: 'week',
          rows: [{ key: '2026-11-30', minutes: 30, week: '2026-11-30' }],
        })}
      />,
    )
    expect(screen.getByText(/^Semaine du 30 nov\. 2026$/)).toBeVisible()
  })
})
