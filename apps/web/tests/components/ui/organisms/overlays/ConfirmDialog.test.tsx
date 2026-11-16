import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('ConfirmDialog', () => {
  it('confirme et annule par ses deux boutons', async () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    renderWithProviders(
      <ConfirmDialog
        opened
        title="Inviter un utilisateur"
        confirmLabel="Créer l'invitation"
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        Corps
      </ConfirmDialog>,
    )

    expect(screen.getByRole('dialog', { name: 'Inviter un utilisateur' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: "Créer l'invitation" }))
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))

    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('annule avec Échap', async () => {
    const onCancel = vi.fn()
    renderWithProviders(
      <ConfirmDialog
        opened
        title="Titre"
        confirmLabel="Valider"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    )

    await userEvent.keyboard('{Escape}')

    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('déclare une action destructive comme alertdialog et met le focus sur Annuler', async () => {
    renderWithProviders(
      <ConfirmDialog
        opened
        tone="danger"
        title="Désactiver le compte ?"
        confirmLabel="Désactiver"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      >
        Conséquences
      </ConfirmDialog>,
    )

    expect(screen.getByRole('alertdialog', { name: 'Désactiver le compte ?' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Annuler' })).toHaveFocus()
  })

  it("est absent tant qu'il est fermé", () => {
    renderWithProviders(
      <ConfirmDialog
        opened={false}
        title="Titre"
        confirmLabel="Valider"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
