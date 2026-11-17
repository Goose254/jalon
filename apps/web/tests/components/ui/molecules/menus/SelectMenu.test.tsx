import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { SelectMenu } from '@/components/ui/molecules/menus/SelectMenu'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('SelectMenu', () => {
  it('ouvre ses groupes sous le bouton et appelle le choix', async () => {
    const onSelect = vi.fn()
    renderWithProviders(
      <SelectMenu
        label="Filtres enregistrés"
        groups={[
          {
            key: 'mine',
            label: 'Mes filtres',
            items: [{ key: 'a', label: 'Bugs ouverts', description: 'Sam Durand', onSelect }],
          },
          { key: 'empty', items: [], emptyText: 'Aucun filtre.' },
        ]}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Filtres enregistrés' }))
    expect(await screen.findByText('Mes filtres')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Aucun filtre/ })).toBeDisabled()

    await userEvent.click(screen.getByRole('menuitem', { name: /Bugs ouverts/ }))

    expect(onSelect).toHaveBeenCalledTimes(1)
  })
})
