import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { StepLine } from '@/components/ui/molecules/navigation/StepLine'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const STEPS = [
  { title: 'Méthode', description: 'GitLab ou mot de passe' },
  { title: 'Mot de passe' },
  { title: 'Seconde vérification' },
  { title: 'Codes de récupération' },
]

describe('StepLine', () => {
  it("liste les étapes et annonce l'étape en cours", () => {
    renderWithProviders(
      <StepLine
        steps={STEPS}
        current={3}
      />,
    )

    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(4)
    expect(items[2]).toHaveAttribute('aria-current', 'step')
    expect(items[1]).not.toHaveAttribute('aria-current')
    expect(screen.getByText('GitLab ou mot de passe')).toBeInTheDocument()
  })

  it('coche les étapes passées seulement', () => {
    renderWithProviders(
      <StepLine
        steps={STEPS}
        current={3}
      />,
    )

    const items = screen.getAllByRole('listitem')
    expect(
      within(items[0] as HTMLElement)
        .getByText('Méthode')
        .closest('li')
        ?.querySelector('svg'),
    ).toBeInTheDocument()
    expect(items[2]?.querySelector('svg')).toBeNull()
    expect(items[3]?.querySelector('svg')).toBeNull()
  })
})
