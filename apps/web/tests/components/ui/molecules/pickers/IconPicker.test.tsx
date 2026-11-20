import { useState, type ReactElement } from 'react'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { IconPicker } from '@/components/ui/molecules/pickers/IconPicker'
import type { IconChoice } from '@/components/ui/molecules/types/picker.types'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const Harness = ({ onChange }: { onChange: (choice: IconChoice) => void }): ReactElement => {
  const [value, setValue] = useState<IconChoice>({ icon: null, color: null })

  return (
    <IconPicker
      kind="page"
      value={value}
      label="Changer l'icône"
      onChange={(choice: IconChoice): void => {
        setValue(choice)
        onChange(choice)
      }}
    />
  )
}

const open = async (): Promise<void> => {
  await userEvent.click(screen.getByRole('button', { name: "Changer l'icône" }))
}

describe('IconPicker', () => {
  it('ouvre une grille de quarante icônes nommées en français, et une rangée de couleurs', async () => {
    renderWithProviders(<Harness onChange={vi.fn()} />)
    await open()

    expect(screen.getAllByRole('option').length).toBeGreaterThanOrEqual(40)
    expect(screen.getByRole('option', { name: 'Fusée' })).toBeInTheDocument()
    expect(screen.getAllByRole('radio').length).toBe(7)
  })

  it('cherche par libellé français, sans tenir compte de la casse', async () => {
    renderWithProviders(<Harness onChange={vi.fn()} />)
    await open()

    await userEvent.type(screen.getByRole('textbox', { name: 'Chercher une icône' }), 'FUS')

    expect(
      screen.getAllByRole('option').map((option) => option.getAttribute('aria-label')),
    ).toEqual(['Fusée'])
    await userEvent.clear(screen.getByRole('textbox'))
    await userEvent.type(screen.getByRole('textbox'), 'zzz')
    expect(screen.getByText('Aucune icône ne correspond.')).toBeInTheDocument()
  })

  it('se choisit au clavier : flèche bas depuis la recherche, flèches dans la grille, Entrée', async () => {
    const onChange = vi.fn()
    renderWithProviders(<Harness onChange={onChange} />)
    await open()

    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getAllByRole('option')[0]).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getAllByRole('option')[1]).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getAllByRole('option')[9]).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    expect(onChange).toHaveBeenCalledWith({ icon: 'target', color: null })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('choisit une couleur sans fermer, la rend nommée, et « Icône par défaut » efface tout', async () => {
    const onChange = vi.fn()
    renderWithProviders(<Harness onChange={onChange} />)
    await open()

    await userEvent.click(screen.getByRole('radio', { name: 'Vert' }))
    expect(onChange).toHaveBeenLastCalledWith({ icon: null, color: 'ok' })
    expect(screen.getByRole('radio', { name: 'Vert' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Icône par défaut' }))
    expect(onChange).toHaveBeenLastCalledWith({ icon: null, color: null })
  })

  it('se ferme avec Échap', async () => {
    renderWithProviders(<Harness onChange={vi.fn()} />)
    await open()

    await userEvent.keyboard('{Escape}')

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('garde le focus dans la fenêtre ouverte et le rend au bouton à la fermeture', async () => {
    renderWithProviders(
      <>
        <Harness onChange={vi.fn()} />
        <textarea aria-label="Éditeur" />
      </>,
    )
    await open()
    const search = screen.getByRole('textbox', { name: 'Chercher une icône' })
    expect(search).toHaveFocus()

    // Un élément extérieur qui prend le focus (l'éditeur) le rend aussitôt au champ de recherche.
    screen.getByRole('textbox', { name: 'Éditeur' }).focus()
    expect(search).toHaveFocus()

    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: "Changer l'icône" })).toHaveFocus()
  })
})
