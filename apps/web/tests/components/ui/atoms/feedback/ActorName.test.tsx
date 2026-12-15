import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ActorName } from '@/components/ui/atoms/feedback/ActorName'
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('ActorName', () => {
  it('montre le nom seul pour une personne', () => {
    renderWithProviders(<ActorName name="Ada Admin" />)

    expect(screen.getByText('Ada Admin')).toBeInTheDocument()
    expect(screen.queryByText('Application')).not.toBeInTheDocument()
  })

  it('ajoute la mention « Application » pour un compte de service, sans lien', () => {
    renderWithProviders(
      <ActorName
        name="Robot de livraison"
        kind="service_account"
      />,
    )

    expect(screen.getByText('Robot de livraison')).toBeInTheDocument()
    expect(screen.getByText('Application')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})

describe("UserAvatar d'application", () => {
  it('remplace les initiales par une icône neutre', () => {
    const { container } = renderWithProviders(
      <UserAvatar person={{ displayName: 'Robot de livraison', kind: 'service_account' }} />,
    )

    expect(container.querySelector('[data-application]')).not.toBeNull()
    expect(container.querySelector('svg')).not.toBeNull()
    expect(screen.queryByText('RD')).not.toBeInTheDocument()
  })

  it('garde les initiales pour une personne', () => {
    const { container } = renderWithProviders(<UserAvatar person={{ displayName: 'Ada Admin' }} />)

    expect(container.querySelector('[data-application]')).toBeNull()
    expect(screen.getByText('AA')).toBeInTheDocument()
  })
})

describe("ActorName d'un invité", () => {
  it('ajoute la mention « Invité », sans lien', () => {
    renderWithProviders(
      <ActorName
        name="Claire Externe"
        kind="guest"
      />,
    )

    expect(screen.getByText('Claire Externe')).toBeInTheDocument()
    expect(screen.getByText('Invité')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
