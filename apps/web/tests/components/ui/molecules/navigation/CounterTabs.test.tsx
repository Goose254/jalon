import { useState, type ReactElement } from 'react'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { CounterTabs } from '@/components/ui/molecules/navigation/CounterTabs'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const Harness = (): ReactElement => {
  const [value, setValue] = useState<string>('list')

  return (
    <CounterTabs
      value={value}
      onChange={setValue}
      items={[
        { value: 'list', label: 'Utilisateurs', panel: 'Liste des comptes' },
        { value: 'requests', label: "Demandes d'accès", count: 2, panel: 'Liste des demandes' },
      ]}
    />
  )
}

describe('CounterTabs', () => {
  it('affiche les onglets, le compteur et le panneau actif', () => {
    renderWithProviders(<Harness />)

    expect(screen.getByRole('tab', { name: 'Utilisateurs' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(screen.getByRole('tab', { name: /Demandes d'accès\s*2/ })).toBeInTheDocument()
    expect(screen.getByText('Liste des comptes')).toBeInTheDocument()
    expect(screen.queryByText('Liste des demandes')).not.toBeInTheDocument()
  })

  it('change de panneau au clic', async () => {
    renderWithProviders(<Harness />)

    await userEvent.click(screen.getByRole('tab', { name: /Demandes/ }))

    expect(screen.getByText('Liste des demandes')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Demandes/ })).toHaveAttribute('aria-selected', 'true')
  })
})
