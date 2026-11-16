import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const OPTIONS = [
  { value: 'all', label: 'Tous', count: 9 },
  { value: 'actif', label: 'Actifs', count: 6 },
  { value: 'invite', label: 'Invités', count: 2 },
]

describe('SegmentedFilter', () => {
  it('affiche chaque option avec son compteur dans un groupe nommé', () => {
    renderWithProviders(
      <SegmentedFilter
        label="Filtrer par statut"
        options={OPTIONS}
        value="all"
        onChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('radiogroup', { name: 'Filtrer par statut' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Tous\s*9/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /Actifs\s*6/ })).not.toBeChecked()
  })

  it('transmet la valeur choisie', async () => {
    const onChange = vi.fn()
    renderWithProviders(
      <SegmentedFilter
        label="Filtrer par statut"
        options={OPTIONS}
        value="all"
        onChange={onChange}
      />,
    )

    await userEvent.click(screen.getByText('Invités'))

    expect(onChange).toHaveBeenCalledWith('invite')
  })

  it('accepte des options sans compteur', () => {
    renderWithProviders(
      <SegmentedFilter
        label="Période"
        options={[{ value: '1', label: '24 h' }]}
        value="1"
        onChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('radio', { name: '24 h' })).toBeChecked()
  })
})
