import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { RowActions } from '@/pages/projects/backlog/RowActions'
import { card } from '@tests/utils/planningFixtures'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const issue = card('a', 's')
const props = {
  issue,
  first: false,
  last: false,
  more: false,
  canRank: true,
  targets: [],
  onRank: vi.fn(),
  onMoveTo: vi.fn(),
}

describe('RowActions', () => {
  it('classe par les quatre boutons', async () => {
    const onRank = vi.fn()
    renderWithProviders(
      <RowActions
        {...props}
        onRank={onRank}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Monter A' }))
    await userEvent.click(screen.getByRole('button', { name: 'Descendre A' }))
    await userEvent.click(screen.getByRole('button', { name: 'Mettre A en haut' }))
    await userEvent.click(screen.getByRole('button', { name: 'Mettre A en bas' }))

    expect(onRank.mock.calls.map((call) => call[1])).toEqual(['up', 'down', 'top', 'bottom'])
  })

  it('désactive ce qui ne change rien aux extrémités', () => {
    renderWithProviders(
      <RowActions
        {...props}
        first
      />,
    )

    expect(screen.getByRole('button', { name: 'Monter A' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Mettre A en haut' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Descendre A' })).toBeEnabled()
  })

  it('laisse « En bas » possible quand le groupe a une suite non chargée', () => {
    renderWithProviders(
      <RowActions
        {...props}
        last
        more
      />,
    )

    expect(screen.getByRole('button', { name: 'Descendre A' })).toBeEnabled()
  })

  it('cache les boutons de classement sans le droit de classer', () => {
    renderWithProviders(
      <RowActions
        {...props}
        canRank={false}
      />,
    )

    expect(screen.queryByRole('button', { name: 'Monter A' })).toBeNull()
  })

  it('liste les groupes du menu « Déplacer vers »', async () => {
    const onMoveTo = vi.fn()
    renderWithProviders(
      <RowActions
        {...props}
        canRank={false}
        targets={[
          { key: 's2', label: 'Sprint 2' },
          { key: 'backlog', label: 'Backlog' },
        ]}
        onMoveTo={onMoveTo}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Déplacer A vers' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Déplacer vers Sprint 2' }))

    expect(onMoveTo).toHaveBeenCalledWith(issue, 's2')
  })
})
