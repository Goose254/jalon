import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { AutomationSentence } from '@/pages/projects/settings/gitlab/automations/AutomationSentence'
import { AUTOMATION } from '@tests/utils/gitlabFixtures'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('AutomationSentence', () => {
  it('dit la règle en une phrase avec la branche cible, le dépôt et le statut', () => {
    const { container } = renderWithProviders(<AutomationSentence automation={AUTOMATION} />)

    expect(container).toHaveTextContent(
      'Quand une merge request est fusionnée vers main sur equipe/portail, passer le ticket à Terminé.',
    )
    expect(screen.getByText('main').tagName).toBe('CODE')
    expect(screen.getByText('Terminé', { selector: 'strong' })).toBeInTheDocument()
  })

  it('omet la branche sans motif', () => {
    const { container } = renderWithProviders(
      <AutomationSentence
        automation={{ ...AUTOMATION, trigger: 'merge_request_opened', targetBranchPattern: null }}
      />,
    )

    expect(container).toHaveTextContent('Quand une merge request est ouverte sur equipe/portail,')
    expect(container).not.toHaveTextContent(' vers ')
  })

  it('nomme un événement fermé', () => {
    const { container } = renderWithProviders(
      <AutomationSentence automation={{ ...AUTOMATION, trigger: 'merge_request_closed' }} />,
    )

    expect(container).toHaveTextContent('Quand une merge request est fermée vers main')
  })

  it("rappelle la catégorie du statut, et l'option « aussi depuis terminé »", () => {
    renderWithProviders(
      <AutomationSentence
        automation={{
          ...AUTOMATION,
          fromDone: true,
          targetStatus: { id: 's1', name: 'Relecture', category: 'in_progress' },
        }}
      />,
    )

    expect(screen.getByText('En cours')).toBeInTheDocument()
    expect(screen.getByText("S'applique aussi aux tickets déjà terminés.")).toBeInTheDocument()
  })
})
