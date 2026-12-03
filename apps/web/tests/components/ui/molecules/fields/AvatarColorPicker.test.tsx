import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { AvatarColorPicker } from '@/components/ui/molecules/fields/AvatarColorPicker'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const OPTIONS = [
  { value: 'info', label: 'Bleu' },
  { value: 'ok', label: 'Vert' },
  { value: 'danger', label: 'Rouge' },
] as const

describe('AvatarColorPicker', () => {
  it('est un groupe de boutons radio nommés, la couleur courante cochée', () => {
    renderWithProviders(
      <AvatarColorPicker
        legend="Couleur de l'avatar"
        initials="CL"
        options={OPTIONS}
        value="ok"
        onChange={vi.fn()}
      />,
    )

    const group = screen.getByRole('group', { name: "Couleur de l'avatar" })
    expect(group).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(screen.getByRole('radio', { name: 'Vert' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Bleu' })).not.toBeChecked()
  })

  it('porte le nom de la couleur de la palette, jamais une valeur, et les initiales', () => {
    const { container } = renderWithProviders(
      <AvatarColorPicker
        legend="Couleur"
        initials="CL"
        options={OPTIONS}
        value={null}
        onChange={vi.fn()}
      />,
    )

    const swatches = container.querySelectorAll('[data-avatar-color]')
    expect([...swatches].map((node) => node.getAttribute('data-avatar-color'))).toEqual([
      'info',
      'ok',
      'danger',
    ])
    expect(swatches[0]).toHaveTextContent('CL')
  })

  it('appelle onChange avec le nom choisi, au clic comme au clavier', async () => {
    const onChange = vi.fn()
    renderWithProviders(
      <AvatarColorPicker
        legend="Couleur"
        initials="CL"
        options={OPTIONS}
        value="info"
        onChange={onChange}
      />,
    )

    await userEvent.click(screen.getByRole('radio', { name: 'Rouge' }))
    screen.getByRole('radio', { name: 'Bleu' }).focus()
    await userEvent.keyboard('{ArrowRight}')

    expect(onChange).toHaveBeenNthCalledWith(1, 'danger')
    expect(onChange).toHaveBeenNthCalledWith(2, 'ok')
  })

  it('ne répond plus quand il est figé', async () => {
    const onChange = vi.fn()
    renderWithProviders(
      <AvatarColorPicker
        legend="Couleur"
        initials="CL"
        options={OPTIONS}
        value="info"
        disabled
        onChange={onChange}
      />,
    )

    await userEvent.click(screen.getByRole('radio', { name: 'Vert' }))

    expect(onChange).not.toHaveBeenCalled()
  })
})
