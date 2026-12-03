import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { SubtasksRefusalDialog } from '@/pages/projects/tickets/shared/SubtasksRefusalDialog'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const refusal = (cascade: boolean) => ({
  openSubtasks: 2,
  cascade,
  target: { id: 's', name: 'Terminé' },
})

describe('confirmation des sous-tâches ouvertes', () => {
  it('propose de passer aussi les sous-tâches quand le workflow le permet', async () => {
    const onConfirm = vi.fn()
    renderWithProviders(
      <SubtasksRefusalDialog
        refusal={refusal(true)}
        loading={false}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    )

    expect(screen.getByText(/2 sous-tâches ne sont pas terminées/)).toHaveTextContent('« Terminé »')
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Passer les sous-tâches et le ticket' }))

    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('n explique que le refus quand le workflow ne permet pas de les passer toutes', () => {
    renderWithProviders(
      <SubtasksRefusalDialog
        refusal={refusal(false)}
        loading={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    expect(screen.getByText(/ne vous permet pas de toutes les passer/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Passer les sous-tâches et le ticket' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Fermer' })).toBeInTheDocument()
  })
})
