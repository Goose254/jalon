import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

type Row = { id: string; title: string; version: string; points: string }

const ROWS: Row[] = [{ id: '1', title: 'Page de connexion', version: '1.2', points: '5' }]

const COLUMNS: DataTableColumn<Row>[] = [
  { key: 'title', header: 'Titre', render: (row: Row) => row.title, grow: true },
  { key: 'version', header: 'Version', render: (row: Row) => row.version, hideBelow: 700 },
  { key: 'points', header: 'Points', render: (row: Row) => row.points, hideBelow: 900 },
]

/** Fixe la largeur que jsdom, sans mise en page, donne au cadre du tableau. */
const frameWidth = (width: number): void => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
}

const renderTable = (): void => {
  renderWithProviders(
    <DataTable
      caption="Tickets"
      columns={COLUMNS}
      rows={ROWS}
      getRowKey={(row: Row) => row.id}
    />,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('DataTable adapté à la largeur de son cadre', () => {
  it('garde toutes les colonnes tant que le cadre est assez large', () => {
    frameWidth(1000)
    renderTable()

    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Titre',
      'Version',
      'Points',
    ])
  })

  it('retire les colonnes de moindre intérêt, la plus exigeante d abord', () => {
    frameWidth(800)
    renderTable()

    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Titre',
      'Version',
    ])
    expect(screen.queryByRole('cell', { name: '5' })).not.toBeInTheDocument()
  })

  it('ne garde que les colonnes sans seuil dans un cadre étroit, avec des marges resserrées', () => {
    frameWidth(500)
    renderTable()

    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Titre',
    ])
    expect(screen.getByRole('table').className).toMatch(/tight/)
  })

  it("ne resserre pas les marges quand aucune colonne n'est retirée", () => {
    frameWidth(1000)
    renderTable()

    expect(screen.getByRole('table').className).not.toMatch(/tight/)
  })

  it('marque la colonne qui prend la largeur restante', () => {
    frameWidth(1000)
    renderTable()

    expect(screen.getByRole('cell', { name: 'Page de connexion' })).toHaveAttribute('data-grow')
    expect(screen.getByRole('cell', { name: '1.2' })).not.toHaveAttribute('data-grow')
  })
})
