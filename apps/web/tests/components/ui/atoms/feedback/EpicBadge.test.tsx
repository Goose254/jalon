import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { EpicBadge } from '@/components/ui/atoms/feedback/EpicBadge'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('EpicBadge', () => {
  it("porte le nom de la couleur de l'epic, jamais une valeur, et garde le nom écrit", () => {
    renderWithProviders(<EpicBadge color="warn">Portail</EpicBadge>)

    const badge = screen.getByText('Portail').closest('[data-epic]')
    expect(badge).toHaveAttribute('data-epic-color', 'warn')
    expect(badge).not.toHaveAttribute('data-tone')
  })

  it('porte aussi une couleur propre aux epics', () => {
    renderWithProviders(<EpicBadge color="teal">Portail</EpicBadge>)

    const badge = screen.getByText('Portail').closest('[data-epic]')
    expect(badge).toHaveAttribute('data-epic-color', 'teal')
    expect(badge).not.toHaveAttribute('data-tone')
  })

  it('sans couleur, reste la pastille cernée sans fond', () => {
    renderWithProviders(<EpicBadge color={null}>Portail</EpicBadge>)

    const badge = screen.getByText('Portail').closest('[data-epic]')
    expect(badge).toHaveAttribute('data-tone', 'outline')
    expect(badge).not.toHaveAttribute('data-epic-color')
  })

  it('porte une infobulle quand on la donne', () => {
    renderWithProviders(
      <EpicBadge
        color="ok"
        title="ALP-1 Portail"
      >
        Portail
      </EpicBadge>,
    )

    expect(screen.getByText('Portail').closest('[data-epic]')).toHaveAttribute(
      'title',
      'ALP-1 Portail',
    )
  })
})
