import { useState, type ReactElement } from 'react'
import type { ToneColor } from '@jalon/shared'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ToneSwatches } from '@/components/ui/molecules/pickers/ToneSwatches'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const Harness = ({
  initial,
  onChange,
}: {
  initial: ToneColor | null
  onChange: (color: ToneColor | null) => void
}): ReactElement => {
  const [value, setValue] = useState<ToneColor | null>(initial)

  return (
    <ToneSwatches
      label="Couleur"
      noneLabel="Aucune couleur"
      value={value}
      onChange={(color: ToneColor | null): void => {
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
        value="ok"
        disabled
        onChange={onChange}
      />,
    )

    await userEvent.click(screen.getByRole('radio', { name: 'Rouge' }))

    expect(onChange).not.toHaveBeenCalled()
  })
})
