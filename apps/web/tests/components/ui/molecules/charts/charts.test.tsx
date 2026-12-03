import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { BarChart } from '@/components/ui/molecules/charts/BarChart'
import { LineChart } from '@/components/ui/molecules/charts/LineChart'
import { ScatterChart } from '@/components/ui/molecules/charts/ScatterChart'
import { StackedAreaChart } from '@/components/ui/molecules/charts/StackedAreaChart'
import { formatDayMonth } from '@/components/ui/molecules/charts/chart.utils'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const DAYS = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05']

const tableRows = (): string[][] =>
  within(screen.getByRole('region'))
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.querySelectorAll('th,td')].map((cell) => cell.textContent ?? ''))

describe('graphique en lignes', () => {
  const render = () =>
    renderWithProviders(
      <LineChart
        title="Burndown"
        description="Reste à faire par jour."
        categories={DAYS}
        formatCategory={formatDayMonth}
        xLabel="Jour"
        yLabel="Points"
        series={[
          { key: 'remaining', label: 'Reste', values: [11, 11, 14, null] },
          { key: 'ideal', label: 'Idéal', values: [11, 8.3, 5.5, 2.8], dashed: true },
        ]}
        markers={[{ index: 2, label: '1 entré' }]}
      />,
    )

  it('le tableau porte exactement les valeurs dessinées, un trou écrit « - »', () => {
    render()

    expect(tableRows()).toEqual([
      ['02/11', '11', '11'],
      ['03/11', '11', '8,3'],
      ['04/11', '14', '5,5'],
      ['05/11', '-', '2,8'],
    ])
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Jour',
      'Reste',
      'Idéal',
    ])
  })

  it('dessine une ligne par série (la droite idéale en tirets), des axes nommés et une légende', () => {
    const { container } = render()

    expect(container.querySelectorAll('path[data-dashed]')).toHaveLength(1)
    expect(container.querySelectorAll('g[data-series] path')).toHaveLength(2)
    expect(screen.getAllByText('Points').length).toBeGreaterThan(0)
    expect(screen.getByRole('group', { name: 'Burndown' })).toBeInTheDocument()
    // La légende nomme chaque série.
    expect(screen.getAllByText('Reste').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Idéal').length).toBeGreaterThan(0)
  })

  it("les flèches parcourent les jours et l'info-bulle dit les mêmes valeurs que le tableau", () => {
    render()
    const plot = screen.getByRole('group', { name: /Burndown\. Reste à faire par jour/ })

    fireEvent.focus(plot)
    expect(screen.getByRole('status')).toHaveTextContent('02/11')
    fireEvent.keyDown(plot, { key: 'ArrowRight' })
    fireEvent.keyDown(plot, { key: 'ArrowRight' })
    const tip = screen.getByRole('status')

    expect(tip).toHaveTextContent('04/11')
    expect(tip).toHaveTextContent('Reste : 14')
    expect(tip).toHaveTextContent('Idéal : 5,5')
    expect(tip).toHaveTextContent('1 entré')
    fireEvent.keyDown(plot, { key: 'End' })
    expect(screen.getByRole('status')).toHaveTextContent('Reste : -')
    fireEvent.keyDown(plot, { key: 'Escape' })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('ne se laisse pas parcourir quand il est vide', () => {
    renderWithProviders(
      <LineChart
        title="Vide"
        description="d"
        categories={[]}
        formatCategory={formatDayMonth}
        xLabel="Jour"
        yLabel="Points"
        series={[{ key: 'a', label: 'A', values: [] }]}
      />,
    )
    const plot = screen.getByRole('group', { name: /Vide\. d/ })
    fireEvent.focus(plot)
    fireEvent.keyDown(plot, { key: 'ArrowRight' })

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})

describe('aires empilées', () => {
  it('la pile et le tableau donnent le même total par jour', () => {
    const { container } = renderWithProviders(
      <StackedAreaChart
        title="Flux"
        description="Tickets par état."
        categories={DAYS.slice(0, 3)}
        formatCategory={formatDayMonth}
        xLabel="Jour"
        yLabel="Tickets"
        series={[
          { key: 'done', label: 'Terminé', values: [0, 1, 2] },
          { key: 'doing', label: 'En cours', values: [1, 1, 1] },
          { key: 'todo', label: 'À faire', values: [2, 1, 0] },
        ]}
      />,
    )

    expect(tableRows()).toEqual([
      ['02/11', '0', '1', '2', '3'],
      ['03/11', '1', '1', '1', '3'],
      ['04/11', '2', '1', '0', '3'],
    ])
    expect(container.querySelectorAll('path[data-series]')).toHaveLength(3)
  })
})

describe('barres groupées', () => {
  it('une barre par série et par catégorie, la droite de référence dans la légende, le tableau exact', () => {
    const { container } = renderWithProviders(
      <BarChart
        title="Vélocité"
        description="Engagé et terminé."
        categories={['Sprint 1', 'Sprint 2']}
        formatCategory={(name) => name}
        xLabel="Sprint"
        yLabel="Points"
        series={[
          { key: 'committed', label: 'Engagé', values: [11, 10] },
          { key: 'completed', label: 'Terminé', values: [8, 8] },
        ]}
        references={[{ label: 'Moyenne terminée', value: 8 }]}
      />,
    )

    expect(container.querySelectorAll('rect[class*="bar"]')).toHaveLength(4)
    expect(container.querySelectorAll('line[class*="reference"]')).toHaveLength(1)
    expect(screen.getByText(/Moyenne terminée : 8/)).toBeInTheDocument()
    expect(tableRows()).toEqual([
      ['Sprint 1', '11', '8'],
      ['Sprint 2', '10', '8'],
    ])
  })
})

describe('nuage de points', () => {
  const DAY = 86_400_000
  const points = [
    { key: 'T-2', label: 'T-2 - Deux', x: 2 * DAY, y: 3 },
    { key: 'T-1', label: 'T-1 - Un', x: 1 * DAY, y: 1.5 },
    { key: 'T-3', label: 'T-3 - Trois', x: 9 * DAY, y: 10 },
  ]

  it("le tableau liste les points dans l'ordre du temps, avec la durée exacte", () => {
    const { container } = renderWithProviders(
      <ScatterChart
        title="Durées"
        description="Un point par ticket."
        points={points}
        references={[{ label: 'Médiane', value: 3 }]}
        formatX={(x) => `J${x / DAY}`}
        xLabel="Terminé le"
        yLabel="Jours"
      />,
    )

    expect(container.querySelectorAll('circle')).toHaveLength(3)
    expect(tableRows()).toEqual([
      ['T-1 - Un (J1)', '1,5'],
      ['T-2 - Deux (J2)', '3'],
      ['T-3 - Trois (J9)', '10'],
    ])
  })

  it("le clavier parcourt les points dans l'ordre du temps", () => {
    renderWithProviders(
      <ScatterChart
        title="Durées"
        description="Un point par ticket."
        points={points}
        references={[]}
        formatX={(x) => `J${x / DAY}`}
        xLabel="Terminé le"
        yLabel="Jours"
      />,
    )
    const plot = screen.getByRole('group', { name: /Durées\. Un point/ })

    fireEvent.focus(plot)
    expect(screen.getByRole('status')).toHaveTextContent('T-1 - Un')
    fireEvent.keyDown(plot, { key: 'ArrowRight' })
    expect(screen.getByRole('status')).toHaveTextContent('J2 : 3')
  })
})
