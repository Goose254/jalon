import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { FIRST_REVEAL_MS } from '@/theme/motion'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

type Person = { id: string; name: string; status: string }

const ROWS: Person[] = [
  { id: '1', name: 'Camille Laurent', status: 'actif' },
  { id: '2', name: 'Marc Girard', status: 'désactivé' },
]

const COLUMNS: DataTableColumn<Person>[] = [
  { key: 'name', header: 'Utilisateur', render: (row: Person) => row.name },
  {
    key: 'status',
    header: 'Statut',
    render: (row: Person) => row.status,
    muted: true,
    align: 'right',
  },
]

afterEach(() => {
  vi.useRealTimers()
})

describe('DataTable', () => {
  it('affiche la légende, les en-têtes et une ligne par élément', () => {
    renderWithProviders(
      <DataTable
        caption="Utilisateurs"
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(row: Person) => row.id}
      />,
    )

    expect(screen.getByRole('table', { name: 'Utilisateurs' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Utilisateur' })).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(3)
    expect(screen.getByRole('cell', { name: 'Camille Laurent' })).toBeInTheDocument()
  })

  it('rend les lignes cliquables à la souris et au clavier', async () => {
    const onRowClick = vi.fn()
    renderWithProviders(
      <DataTable
        caption="Utilisateurs"
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(row: Person) => row.id}
        onRowClick={onRowClick}
      />,
    )
    const row = screen.getByRole('cell', { name: 'Camille Laurent' }).closest('tr') as HTMLElement

    await userEvent.click(row)
    row.focus()
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard(' ')

    expect(onRowClick).toHaveBeenCalledTimes(3)
    expect(onRowClick).toHaveBeenCalledWith(ROWS[0])
    expect(row).toHaveAttribute('tabindex', '0')
  })

  it('laisse les lignes inertes sans onRowClick', () => {
    renderWithProviders(
      <DataTable
        caption="Utilisateurs"
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(row: Person) => row.id}
      />,
    )

    expect(screen.getByRole('cell', { name: 'Camille Laurent' }).closest('tr')).not.toHaveAttribute(
      'tabindex',
    )
  })

  it("affiche l'état vide à la place du tableau", () => {
    renderWithProviders(
      <DataTable
        caption="Utilisateurs"
        columns={COLUMNS}
        rows={[]}
        getRowKey={(row: Person) => row.id}
        emptyState="Aucun utilisateur"
      />,
    )

    expect(screen.getByText('Aucun utilisateur')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('révèle les lignes en cascade au premier affichage seulement', () => {
    vi.useFakeTimers()
    renderWithProviders(
      <DataTable
        caption="Utilisateurs"
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(row: Person) => row.id}
        reveal
      />,
    )
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)

    expect(rows[1]).toHaveClass('jl-stagger')
    expect(rows[1]).toHaveStyle({ '--jl-i': '1' })

    act(() => {
      vi.advanceTimersByTime(FIRST_REVEAL_MS + 10)
    })

    expect(rows[1]).not.toHaveClass('jl-stagger')
  })

  it('ne révèle rien sans reveal', () => {
    renderWithProviders(
      <DataTable
        caption="Utilisateurs"
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(row: Person) => row.id}
      />,
    )

    expect(screen.getByRole('cell', { name: 'Camille Laurent' }).closest('tr')).not.toHaveClass(
      'jl-stagger',
    )
  })

  it('estompe une ligne désactivée', () => {
    renderWithProviders(
      <DataTable
        caption="Utilisateurs"
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(row: Person) => row.id}
        isRowMuted={(row: Person) => row.status === 'désactivé'}
      />,
    )

    const muted = screen.getByRole('cell', { name: 'Marc Girard' }).closest('tr')
    const normal = screen.getByRole('cell', { name: 'Camille Laurent' }).closest('tr')
    expect(muted?.className).not.toEqual(normal?.className)
  })

  it('retire son cadre quand il est posé dans une carte', () => {
    const frameOf = (embedded: boolean): string | undefined => {
      const { unmount } = renderWithProviders(
        <DataTable
          embedded={embedded}
          caption="Utilisateurs"
          columns={COLUMNS}
          rows={ROWS}
          getRowKey={(row: Person) => row.id}
        />,
      )
      const className: string | undefined = screen.getByRole('table').parentElement?.className
      unmount()

      return className
    }

    expect(frameOf(true)).not.toEqual(frameOf(false))
  })
})
