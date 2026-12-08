import { useState, type ReactElement } from 'react'
import { EPIC_COLORS, type EpicColor } from '@jalon/shared'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ToneSwatchButton } from '@/components/ui/molecules/pickers/ToneSwatchButton'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const Harness = ({
  initial,
  onChange,
}: {
  initial: EpicColor | null
  onChange: (color: EpicColor | null) => void
}): ReactElement => {
  const [value, setValue] = useState<EpicColor | null>(initial)

  return (
    <ToneSwatchButton
      buttonLabel="Couleur de l'epic ALP-1"
      label="Couleur de ALP-1"
      noneLabel="Aucune couleur"
      colors={EPIC_COLORS}
      value={value}
      onChange={(color: EpicColor | null): void => {
        setValue(color)
        onChange(color)
      }}
    />
  )
}

const trigger = (): HTMLElement => screen.getByRole('button', { name: "Couleur de l'epic ALP-1" })

describe('ToneSwatchButton', () => {
  it('montre la couleur courante et ouvre la grille au clic', async () => {
    renderWithProviders(
      <Harness
        initial="violet"
        onChange={vi.fn()}
      />,
    )

    expect(trigger()).toHaveAttribute('title', 'Violet')
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()

    await userEvent.click(trigger())

    expect(trigger()).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('radiogroup', { name: 'Couleur de ALP-1' })).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(13)
  })

  it('un choix ferme la grille, appelle onChange et rend le focus au bouton', async () => {
    const onChange = vi.fn()
    renderWithProviders(
      <Harness
        initial={null}
        onChange={onChange}
      />,
    )

    await userEvent.click(trigger())
    await userEvent.click(screen.getByRole('radio', { name: 'Sarcelle' }))

    expect(onChange).toHaveBeenCalledWith('teal')
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(trigger()).toHaveFocus()
    expect(trigger()).toHaveAttribute('title', 'Sarcelle')
  })

  it('Échap ferme la grille sans rien changer', async () => {
    const onChange = vi.fn()
    renderWithProviders(
      <Harness
        initial="ok"
        onChange={onChange}
      />,
    )

    await userEvent.click(trigger())
    await userEvent.keyboard('{Escape}')

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(trigger()).toHaveFocus()
  })
})
