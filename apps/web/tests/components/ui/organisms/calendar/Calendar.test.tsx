import { useState, type ReactElement } from 'react'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Calendar } from '@/components/ui/organisms/calendar/Calendar'
import type { CalendarItem, CalendarPeriod } from '@/components/ui/organisms/types/calendar.types'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const item = (id: string, date: string, extra: Partial<CalendarItem> = {}): CalendarItem => ({
  id,
  date,
  start: null,
  label: id,
  title: `Titre ${id}`,
  href: `/projets/p/tickets/${id}`,
  statusLabel: 'À faire',
  tone: 'neutral',
  edge: null,
  done: false,
  overdue: false,
  movable: true,
  ...extra,
})

type HarnessProps = {
  initial: CalendarPeriod
  items: CalendarItem[]
  onRequestMove?: (entry: CalendarItem) => void
}

const Harness = ({ initial, items, onRequestMove }: HarnessProps): ReactElement => {
  const [period, setPeriod] = useState<CalendarPeriod>(initial)

  return (
    <Calendar
      label="Calendrier des tickets"
      period={period}
      today="2026-12-10"
      onPeriodChange={setPeriod}
      items={items}
      onRequestMove={onRequestMove}
      onMove={vi.fn()}
    />
  )
}

describe('Calendar', () => {
  it("montre un mois en grille, aujourd'hui nommé et les jours voisins présents", () => {
    renderWithProviders(
      <Harness
        initial={{ view: 'month', month: '2026-12' }}
        items={[item('A-1', '2026-12-10'), item('A-2', '2026-12-09', { overdue: true })]}
      />,
    )

    const grid: HTMLElement = screen.getByRole('grid', { name: 'Calendrier des tickets' })
    expect(within(grid).getAllByRole('row')).toHaveLength(6)
    expect(within(grid).getAllByRole('columnheader')).toHaveLength(8)
    const today: HTMLElement = screen.getByRole('gridcell', { name: /jeudi 10 décembre 2026/i })
    expect(today).toHaveAccessibleName(/Aujourd'hui/)
    expect(today).toHaveAccessibleName(/1 élément/)
    expect(within(today).getByRole('link', { name: /A-1/ })).toHaveAttribute(
      'href',
      '/projets/p/tickets/A-1',
    )
    expect(screen.getByText(/en retard/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Décembre 2026' })).toHaveAttribute(
      'aria-live',
      'polite',
    )
  })

  it('montre trois éléments par jour puis « + n autres », qui liste le jour entier', async () => {
    renderWithProviders(
      <Harness
        initial={{ view: 'month', month: '2026-12' }}
        items={['A-1', 'A-2', 'A-3', 'A-4', 'A-5'].map((id: string) => item(id, '2026-12-15'))}
      />,
    )

    const day: HTMLElement = screen.getByRole('gridcell', { name: /mardi 15 décembre 2026/i })
    expect(within(day).getAllByRole('link')).toHaveLength(3)
    await userEvent.click(within(day).getByRole('button', { name: /2 autres/ }))

    const dialog: HTMLElement = await screen.findByRole('dialog')
    expect(within(dialog).getAllByRole('link')).toHaveLength(5)
  })

  it('se déplace au clavier et change de mois au-delà de la grille', async () => {
    renderWithProviders(
      <Harness
        initial={{ view: 'month', month: '2026-12' }}
        items={[]}
      />,
    )

    const today: HTMLElement = screen.getByRole('gridcell', { name: /jeudi 10 décembre 2026/i })
    expect(today).toHaveAttribute('tabindex', '0')
    today.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('gridcell', { name: /vendredi 11 décembre 2026/i })).toHaveFocus()
    await userEvent.keyboard('{End}')
    expect(screen.getByRole('gridcell', { name: /dimanche 13 décembre 2026/i })).toHaveFocus()
    await userEvent.keyboard('{PageDown}')
    expect(await screen.findByRole('heading', { name: 'Janvier 2027' })).toBeInTheDocument()
    expect(screen.getByRole('gridcell', { name: /mercredi 13 janvier 2027/i })).toHaveFocus()
  })

  it('montre une semaine, et passe à la suivante', async () => {
    renderWithProviders(
      <Harness
        initial={{ view: 'week', week: '2026-W50' }}
        items={[item('A-1', '2026-12-13')]}
      />,
    )

    expect(screen.getAllByRole('gridcell')).toHaveLength(7)
    expect(screen.getByRole('heading', { name: /Semaine 50/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Semaine suivante' }))
    expect(screen.getByRole('heading', { name: /Semaine 51/ })).toBeInTheDocument()
  })

  it('propose « Changer la date » sur un élément déplaçable seulement', async () => {
    const onRequestMove = vi.fn()
    renderWithProviders(
      <Harness
        initial={{ view: 'month', month: '2026-12' }}
        items={[
          item('A-1', '2026-12-10'),
          item('A-2', '2026-12-11', { movable: false, done: true }),
        ]}
        onRequestMove={onRequestMove}
      />,
    )

    expect(screen.getAllByRole('button', { name: /Changer la date/ })).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: /Changer la date/ }))
    expect(onRequestMove).toHaveBeenCalledWith(expect.objectContaining({ id: 'A-1' }))
    expect(screen.getByText(/terminé/)).toBeInTheDocument()
  })
})
