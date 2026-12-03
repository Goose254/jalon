import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { BandedRule } from '@/components/ui/atoms/feedback/BandedRule'
import { DrawnCheck } from '@/components/ui/atoms/feedback/DrawnCheck'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('StatusBadge', () => {
  it.each(['ok', 'warn', 'danger', 'neutral', 'info', 'outline'] as const)(
    'porte le ton %s',
    (tone) => {
      renderWithProviders(<StatusBadge tone={tone}>Actif</StatusBadge>)

      expect(screen.getByText('Actif').closest('[data-tone]')).toHaveAttribute('data-tone', tone)
    },
  )
})

describe('UserAvatar', () => {
  it('porte le nom de la couleur choisie dans la palette, jamais une valeur, et rien sans choix', () => {
    const chosen = renderWithProviders(
      <UserAvatar
        person={{ displayName: 'Sophie Bernard', avatar: { kind: 'initials', color: 'ok' } }}
      />,
    )
    expect(chosen.container.querySelector('[data-avatar-color]')).toHaveAttribute(
      'data-avatar-color',
      'ok',
    )
    chosen.unmount()
    const none = renderWithProviders(<UserAvatar person={{ displayName: 'Sophie Bernard' }} />)
    expect(none.container.querySelector('[data-avatar-color]')).toBeNull()
    none.unmount()
    const application = renderWithProviders(
      <UserAvatar
        person={{
          displayName: 'Robot',
          kind: 'service_account',
          avatar: { kind: 'initials', color: 'danger' },
        }}
      />,
    )
    expect(application.container.querySelector('[data-avatar-color]')).toBeNull()
  })

  it("affiche les initiales, masquées aux lecteurs d'écran", () => {
    const { container } = renderWithProviders(
      <UserAvatar person={{ displayName: 'Sophie Bernard' }} />,
    )

    const avatar = container.querySelector('.mantine-Avatar-root')
    expect(avatar?.textContent).toBe('SB')
    expect(avatar).toHaveAttribute('aria-hidden', 'true')
  })

  it('porte la grande taille', () => {
    const { container } = renderWithProviders(
      <UserAvatar
        person={{ displayName: 'Sophie Bernard' }}
        size="lg"
      />,
    )

    expect(container.querySelector('.mantine-Avatar-root')).toHaveAttribute(
      'data-avatar-size',
      'lg',
    )
  })
})

describe('InlineAlert', () => {
  it('annonce le danger comme alerte', () => {
    renderWithProviders(<InlineAlert tone="danger">Mot de passe incorrect.</InlineAlert>)

    expect(screen.getByRole('alert')).toHaveTextContent('Mot de passe incorrect.')
  })

  it.each(['ok', 'info', 'warn'] as const)('annonce le ton %s comme statut', (tone) => {
    renderWithProviders(<InlineAlert tone={tone}>Fait.</InlineAlert>)

    expect(screen.getByRole('status')).toHaveTextContent('Fait.')
  })

  it('dessine la coche de succès', () => {
    const { container } = renderWithProviders(<InlineAlert tone="ok">Activée.</InlineAlert>)

    expect(container.querySelector('.jl-draw')).toBeInTheDocument()
  })
})

describe('DrawnCheck', () => {
  it('prend la taille demandée', () => {
    const { container } = renderWithProviders(<DrawnCheck size={40} />)

    expect(container.querySelector('svg')).toHaveAttribute('width', '40')
  })
})

describe('BandedRule', () => {
  it('est décorative, courte par défaut et longue sur demande', () => {
    const { container } = renderWithProviders(
      <>
        <BandedRule />
        <BandedRule variant="long" />
      </>,
    )

    const rules = container.querySelectorAll('[aria-hidden="true"]')
    expect(rules).toHaveLength(2)
    expect(rules[0]?.className).not.toEqual(rules[1]?.className)
  })
})
