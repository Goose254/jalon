import { useState, type ReactElement } from 'react'
import { EPIC_COLORS, TONE_COLORS, type EpicColor } from '@jalon/shared'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ToneSwatches } from '@/components/ui/molecules/pickers/ToneSwatches'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const Harness = ({
  initial,
  onChange,
  colors = TONE_COLORS,
}: {
  initial: EpicColor | null
  onChange: (color: EpicColor | null) => void
  colors?: readonly EpicColor[]
}): ReactElement => {
  const [value, setValue] = useState<EpicColor | null>(initial)

  return (
    <ToneSwatches
      label="Couleur"
      noneLabel="Aucune couleur"
      colors={colors}
      value={value}
      onChange={(color: EpicColor | null): void => {
        setValue(color)
        onChange(color)
      }}
    />
  )
}

const names = (): (string | null)[] =>
  screen
    .getAllByRole('radio')
    .map((radio: HTMLElement): string | null => radio.getAttribute('aria-label'))

describe('ToneSwatches', () => {
  it('nomme le groupe et chaque pastille en français, « Aucune couleur » en tête', () => {
    renderWithProviders(
      <Harness
        initial={null}
        onChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('radiogroup', { name: 'Couleur' })).toBeInTheDocument()
    expect(names()).toEqual([
      'Aucune couleur',
      'Vermillon',
      'Bleu',
      'Vert',
      'Ambre',
      'Rouge',
      'Gris',
    ])
    expect(screen.getByRole('radio', { name: 'Aucune couleur' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })

  it("n'offre qu'un arrêt de tabulation : la pastille choisie", async () => {
    renderWithProviders(
      <Harness
        initial="ok"
        onChange={vi.fn()}
      />,
    )

    await userEvent.tab()

    expect(screen.getByRole('radio', { name: 'Vert' })).toHaveFocus()
    expect(
      screen.getAllByRole('radio').filter((radio: HTMLElement): boolean => radio.tabIndex === 0),
    ).toHaveLength(1)
  })

  it('les flèches, Début et Fin déplacent le focus sans choisir ; Entrée et Espace choisissent', async () => {
    const onChange = vi.fn()
    renderWithProviders(
      <Harness
        initial={null}
        onChange={onChange}
      />,
    )

    await userEvent.tab()
    await userEvent.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByRole('radio', { name: 'Bleu' })).toHaveFocus()
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.keyboard('{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('info')
    expect(screen.getByRole('radio', { name: 'Bleu' })).toHaveAttribute('aria-checked', 'true')

    await userEvent.keyboard('{End}')
    expect(screen.getByRole('radio', { name: 'Gris' })).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getByRole('radio', { name: 'Aucune couleur' })).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(screen.getByRole('radio', { name: 'Gris' })).toHaveFocus()
    await userEvent.keyboard('{Home}{ArrowUp}')
    expect(screen.getByRole('radio', { name: 'Gris' })).toHaveFocus()
    await userEvent.keyboard('{Home} ')
    expect(onChange).toHaveBeenLastCalledWith(null)
  })

  it('se fige quand le choix est désactivé', async () => {
    const onChange = vi.fn()
    renderWithProviders(
      <ToneSwatches
        label="Couleur"
        noneLabel="Aucune couleur"
        colors={TONE_COLORS}
        value="ok"
        disabled
        onChange={onChange}
      />,
    )

    await userEvent.click(screen.getByRole('radio', { name: 'Rouge' }))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('propose la liste reçue, dans son ordre', () => {
    renderWithProviders(
      <Harness
        initial="teal"
        colors={['teal', 'warn']}
        onChange={vi.fn()}
      />,
    )

    expect(names()).toEqual(['Aucune couleur', 'Sarcelle', 'Ambre'])
    expect(screen.getByRole('radio', { name: 'Sarcelle' })).toHaveAttribute('aria-checked', 'true')
  })

  it("nomme les douze couleurs d'un epic et passe d'une ligne de la grille à la suivante", async () => {
    const onChange = vi.fn()
    renderWithProviders(
      <Harness
        initial="neutral"
        colors={EPIC_COLORS}
        onChange={onChange}
      />,
    )

    expect(names()).toEqual([
      'Aucune couleur',
      'Vermillon',
      'Bleu',
      'Vert',
      'Ambre',
      'Rouge',
      'Gris',
      'Orange',
      'Olive',
      'Sarcelle',
      'Bleu ciel',
      'Violet',
      'Magenta',
    ])

    // Gris ferme la première ligne de sept ; la flèche continue sur la seconde.
    await userEvent.tab()
    expect(screen.getByRole('radio', { name: 'Gris' })).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: 'Orange' })).toHaveFocus()
    await userEvent.keyboard('{End}{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('magenta')
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(onChange).toHaveBeenLastCalledWith(null)
  })
})
