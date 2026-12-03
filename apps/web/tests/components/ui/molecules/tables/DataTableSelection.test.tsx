import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import { SelectionBar } from '@/components/ui/molecules/tables/SelectionBar'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

type Item = { id: string; name: string }

const ROWS: Item[] = [
  { id: '1', name: 'Alpha' },
  { id: '2', name: 'Bravo' },
]
const COLUMNS: DataTableColumn<Item>[] = [
  { key: 'name', header: 'Nom', render: (row: Item) => row.name },
]

const table = (
  selected: string[],
  handlers = { onToggle: vi.fn(), onTogglePage: vi.fn(), onRowClick: vi.fn() },
) =>
  renderWithProviders(
    <DataTable
      caption="Éléments"
      columns={COLUMNS}
      rows={ROWS}
      getRowKey={(row: Item) => row.id}
      onRowClick={handlers.onRowClick}
      selection={{
        selected: new Set(selected),
        onToggle: handlers.onToggle,
        onTogglePage: handlers.onTogglePage,
        rowLabel: (row: Item) => `Choisir ${row.name}`,
        pageLabel: 'Choisir toute la page',
      }}
    />,
  )

describe('DataTable avec sélection', () => {
  it('ajoute une colonne de cases nommées, dont celle de l en-tête pour toute la page', () => {
    table(['1'])

    expect(screen.getByRole('checkbox', { name: 'Choisir Alpha' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Choisir Bravo' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Choisir toute la page' })).toBePartiallyChecked()
  })

  it('une case coche la ligne sans l ouvrir, et porte l état de Maj', async () => {
    const handlers = { onToggle: vi.fn(), onTogglePage: vi.fn(), onRowClick: vi.fn() }
    table([], handlers)
    const user = userEvent.setup()

    await user.click(screen.getByRole('checkbox', { name: 'Choisir Alpha' }))
    await user.keyboard('{Shift>}')
    await user.click(screen.getByRole('checkbox', { name: 'Choisir Bravo' }))
    await user.keyboard('{/Shift}')

    expect(handlers.onToggle.mock.calls).toEqual([
      ['1', false],
      ['2', true],
    ])
    expect(handlers.onRowClick).not.toHaveBeenCalled()
  })

  it('l espace sur une case la coche et n ouvre pas la ligne', async () => {
    const handlers = { onToggle: vi.fn(), onTogglePage: vi.fn(), onRowClick: vi.fn() }
    table([], handlers)
    const user = userEvent.setup()

    screen.getByRole('checkbox', { name: 'Choisir Alpha' }).focus()
    await user.keyboard(' ')

    expect(handlers.onToggle).toHaveBeenCalledWith('1', false)
    expect(handlers.onRowClick).not.toHaveBeenCalled()
  })

  it('la case de l en-tête coche toute la page', async () => {
    const handlers = { onToggle: vi.fn(), onTogglePage: vi.fn(), onRowClick: vi.fn() }
    table([], handlers)

    await userEvent.setup().click(screen.getByRole('checkbox', { name: 'Choisir toute la page' }))

    expect(handlers.onTogglePage).toHaveBeenCalledOnce()
  })
})

describe('SelectionBar', () => {
  const bar = (over: Partial<Parameters<typeof SelectionBar>[0]> = {}) => {
    const handlers = { onSelectPage: vi.fn(), onSelectAll: vi.fn(), onClear: vi.fn() }
    renderWithProviders(
      <SelectionBar
        label="Actions"
        count={2}
        summary="2 éléments sélectionnés"
        allOnPage={false}
        selectPageLabel="Tout sélectionner"
        selectAllLabel="Tous les résultats"
        clearLabel="Tout désélectionner"
        {...handlers}
        {...over}
      >
        <button type="button">Agir</button>
      </SelectionBar>,
    )

    return handlers
  }

  it('annonce le compte, étend la sélection et la vide, au clavier comme à la souris', async () => {
    const handlers = bar()
    const user = userEvent.setup()

    expect(screen.getByRole('region', { name: 'Actions' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('2 éléments sélectionnés')
    await user.click(screen.getByRole('button', { name: 'Tout sélectionner' }))
    await user.click(screen.getByRole('button', { name: 'Tous les résultats' }))
    screen.getByRole('button', { name: 'Tout désélectionner' }).focus()
    await user.keyboard('{Enter}')

    expect(handlers.onSelectPage).toHaveBeenCalledOnce()
    expect(handlers.onSelectAll).toHaveBeenCalledOnce()
    expect(handlers.onClear).toHaveBeenCalledOnce()
  })

  it('n offre plus de cocher la page quand elle l est, ni les résultats sans libellé', () => {
    bar({ allOnPage: true, selectAllLabel: undefined })

    expect(screen.queryByRole('button', { name: 'Tout sélectionner' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tous les résultats' })).toBeNull()
  })
})
