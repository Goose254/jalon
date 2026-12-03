import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('ActionMenu', () => {
  it("ouvre ses actions sous le bouton et appelle l'action choisie", async () => {
    const onSelect = vi.fn()
    renderWithProviders(
      <ActionMenu
        label="Actions sur Accueil"
        items={[{ key: 'move', label: 'Déplacer', onSelect }]}
      />,
    )
    const trigger: HTMLElement = screen.getByRole('button', { name: 'Actions sur Accueil' })
    expect(trigger).toHaveAttribute('data-size', 'md')

    await userEvent.click(trigger)
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Déplacer' }))

    expect(onSelect).toHaveBeenCalledTimes(1)
  })

  it('porte la taille compacte sur son bouton', () => {
    renderWithProviders(
      <ActionMenu
        label="Actions sur Accueil"
        items={[{ key: 'move', label: 'Déplacer', onSelect: vi.fn() }]}
        size="sm"
      />,
    )

    expect(screen.getByRole('button', { name: 'Actions sur Accueil' })).toHaveAttribute(
      'data-size',
      'sm',
    )
  })
})
