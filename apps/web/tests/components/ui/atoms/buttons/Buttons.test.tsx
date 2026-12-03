import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('boutons', () => {
  it.each([
    ['PrimaryButton', PrimaryButton],
    ['SecondaryButton', SecondaryButton],
    ['DefaultButton', DefaultButton],
    ['DangerButton', DangerButton],
  ])('%s déclenche onClick', async (_name, Component) => {
    const onClick = vi.fn()
    renderWithProviders(<Component onClick={onClick}>Valider</Component>)

    await userEvent.click(screen.getByRole('button', { name: 'Valider' }))

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['PrimaryButton', PrimaryButton],
    ['SecondaryButton', SecondaryButton],
    ['DefaultButton', DefaultButton],
    ['DangerButton', DangerButton],
  ])('%s désactivé ne déclenche pas onClick', async (_name, Component) => {
    const onClick = vi.fn()
    renderWithProviders(
      <Component
        disabled
        onClick={onClick}
      >
        Valider
      </Component>,
    )

    const button = screen.getByRole('button', { name: 'Valider' })
    await userEvent.click(button)

    expect(button).toBeDisabled()
    expect(onClick).not.toHaveBeenCalled()
  })

  it('applique la taille demandée, 44 px par défaut', () => {
    renderWithProviders(
      <>
        <PrimaryButton>Grand</PrimaryButton>
        <PrimaryButton size="sm">Petit</PrimaryButton>
      </>,
    )

    expect(screen.getByRole('button', { name: 'Grand' })).toHaveAttribute('data-size', 'md')
    expect(screen.getByRole('button', { name: 'Petit' })).toHaveAttribute('data-size', 'sm')
  })

  it('distingue le bouton de danger cerné du bouton plein', () => {
    renderWithProviders(
      <>
        <DangerButton>Cerné</DangerButton>
        <DangerButton solid>Plein</DangerButton>
      </>,
    )

    expect(screen.getByRole('button', { name: 'Cerné' }).className).not.toEqual(
      screen.getByRole('button', { name: 'Plein' }).className,
    )
  })

  it.each([
    ['PrimaryButton', PrimaryButton, 'markMono'],
    ['SecondaryButton', SecondaryButton, 'markColor'],
    ['DefaultButton', DefaultButton, 'markColor'],
    ['DangerButton', DangerButton, 'markMono'],
  ])(
    '%s en chargement montre le piquet qui défile et reste désactivé',
    (_name, Component, tone) => {
      renderWithProviders(<Component loading>Enregistrer</Component>)

      const button = screen.getByRole('button', { name: 'Enregistrer' })
      const pole = button.querySelector('[data-loader="run"]')
      expect(button).toBeDisabled()
      expect(button).toHaveAttribute('data-loading')
      expect(pole).not.toBeNull()
      expect(pole?.getAttribute('class')).toContain(tone)
    },
  )

  it('donne au piquet de chargement la taille du bouton', () => {
    renderWithProviders(
      <PrimaryButton
        size="sm"
        loading
      >
        Petit
      </PrimaryButton>,
    )

    expect(screen.getByRole('button', { name: 'Petit' }).querySelector('svg')).toHaveAttribute(
      'width',
      '16',
    )
  })
})
