import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { CardBody } from '@/pages/projects/board/CardBody'
import { card } from '@tests/utils/planningFixtures'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const epic = { id: 'e1', key: 'ALP-9', number: 9, title: 'Portail', epicColor: 'ok' as const }

describe('CardBody', () => {
  it("montre la clé, le titre, le type, la priorité, les points, le responsable et l'epic", () => {
    renderWithProviders(
      <CardBody
        issue={card('a', 's', {
          points: 3,
          parent: epic,
          assignee: { id: 'u1', displayName: 'Ada Admin' },
        })}
        projectId="p1"
        pending={false}
      />,
    )

    expect(screen.getByText('A')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ticket a' })).toHaveAttribute(
      'href',
      '/projets/p1/tickets/1',
    )
    expect(screen.getByRole('img', { name: 'Tâche' })).toBeInTheDocument()
    expect(screen.getByText('Moyenne')).toBeInTheDocument()
    expect(screen.getByLabelText('3 points')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Assigné à Ada Admin' })).toBeInTheDocument()
    expect(screen.getByText('Portail')).toBeInTheDocument()
    expect(screen.getByText('Portail').closest('[data-epic]')).toHaveAttribute(
      'data-epic-color',
      'ok',
    )
  })

  it("montre l'avancement des sous-tâches sur la carte du parent, et rien sans sous-tâche", () => {
    const { unmount } = renderWithProviders(
      <CardBody
        issue={card('a', 's', { subtaskCount: 3, subtaskDone: 1 })}
        projectId="p1"
        pending={false}
      />,
    )

    expect(
      screen.getByRole('progressbar', { name: '1 sous-tâches terminées sur 3' }),
    ).toHaveAttribute('value', '1')
    expect(screen.getByText('1/3')).toBeInTheDocument()

    unmount()
    renderWithProviders(
      <CardBody
        issue={card('a', 's')}
        projectId="p1"
        pending={false}
      />,
    )
    expect(screen.queryByRole('progressbar')).toBeNull()
  })

  it('offre le bouton « Déplacer » seulement quand un gestionnaire est donné', async () => {
    const onMove = vi.fn()
    const issue = card('a', 's')
    renderWithProviders(
      <CardBody
        issue={issue}
        projectId="p1"
        pending={false}
        onMove={onMove}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Déplacer A' }))

    expect(onMove).toHaveBeenCalledWith(issue)
  })

  it('sans gestionnaire, pas de bouton « Déplacer »', () => {
    renderWithProviders(
      <CardBody
        issue={card('a', 's')}
        projectId="p1"
        pending={false}
      />,
    )

    expect(screen.queryByRole('button', { name: 'Déplacer A' })).toBeNull()
  })

  it("annonce l'enregistrement en cours aux lecteurs d'écran", () => {
    renderWithProviders(
      <CardBody
        issue={card('a', 's')}
        projectId="p1"
        pending
      />,
    )

    expect(screen.getByText('Enregistrement en cours')).toBeInTheDocument()
  })
})
