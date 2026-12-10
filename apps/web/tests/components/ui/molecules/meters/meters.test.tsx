import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { RankedBars } from '@/components/ui/molecules/meters/RankedBars'
import { SegmentedBar } from '@/components/ui/molecules/meters/SegmentedBar'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('SegmentedBar', () => {
  it('écrit chaque part dans la légende et ne dessine que les parts non nulles', () => {
    const { container } = renderWithProviders(
      <SegmentedBar
        segments={[
          { key: 'a', label: 'À faire', value: 3, valueText: '3 (75 %)', tone: 'neutral' },
          { key: 'b', label: 'En cours', value: 0, valueText: '0 (0 %)', tone: 'info' },
          { key: 'c', label: 'Terminé', value: 1, valueText: '1 (25 %)', tone: 'ok' },
        ]}
      />,
    )

    const items = screen.getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'À faire3 (75 %)',
      'En cours0 (0 %)',
      'Terminé1 (25 %)',
    ])
    const track = container.querySelector('[aria-hidden="true"]')
    expect(track?.children).toHaveLength(2)
    expect((track?.children[0] as HTMLElement).style.flexGrow).toBe('3')
  })
})

describe('RankedBars', () => {
  it('liste chaque ligne avec sa valeur écrite et une barre rapportée à la plus grande', () => {
    renderWithProviders(
      <RankedBars
        label="Charge"
        items={[
          { key: 'a', label: 'Ada', value: 8, valueText: '8 tickets' },
          { key: 'b', label: 'Sam', value: 2, valueText: '2 tickets' },
        ]}
      />,
    )

    const list = screen.getByRole('list', { name: 'Charge' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Ada8 tickets')
    expect(rows[1]).toHaveTextContent('Sam2 tickets')
    const fills = rows.map(
      (row) => (row.querySelector('[aria-hidden="true"] > span') as HTMLElement).style.width,
    )
    expect(fills).toEqual(['100%', '25%'])
  })
})
