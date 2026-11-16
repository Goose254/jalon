import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { SidePanel } from '@/components/ui/organisms/overlays/SidePanel'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('SidePanel', () => {
  it("est absent tant qu'il est fermé", () => {
    renderWithProviders(
      <SidePanel
        opened={false}
        onClose={vi.fn()}
        title="Détail"
      >
        Contenu
      </SidePanel>,
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it("s'ouvre en dialogue nommé par son titre, avec son contenu", () => {
    renderWithProviders(
      <SidePanel
        opened
        onClose={vi.fn()}
        title="Détail de l'utilisateur"
      >
        Contenu du panneau
      </SidePanel>,
    )

    expect(screen.getByRole('dialog', { name: "Détail de l'utilisateur" })).toHaveAttribute(
      'aria-modal',
      'true',
    )
    expect(screen.getByText('Contenu du panneau')).toBeInTheDocument()
  })

  it('se ferme avec Échap et avec le bouton de fermeture', async () => {
    const onClose = vi.fn()
    renderWithProviders(
      <SidePanel
        opened
        onClose={onClose}
        title="Détail"
      >
        Contenu
      </SidePanel>,
    )

    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }))

    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it("garde le focus à l'intérieur", async () => {
    renderWithProviders(
      <>
        <button type="button">Dehors</button>
        <SidePanel
          opened
          onClose={vi.fn()}
          title="Détail"
        >
          <button type="button">Dedans</button>
        </SidePanel>
      </>,
    )

    for (let press = 0; press < 4; press += 1) {
      await userEvent.tab()
      expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
    }
  })

  it('affiche un en-tête personnalisé à la place du titre', () => {
    renderWithProviders(
      <SidePanel
        opened
        onClose={vi.fn()}
        title="Détail"
        header={<span>Sophie Bernard</span>}
      >
        Contenu
      </SidePanel>,
    )

    expect(screen.getByText('Sophie Bernard')).toBeInTheDocument()
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  })
})
