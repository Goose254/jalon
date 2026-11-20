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

  it('désactive la confirmation quand elle est inactive', async () => {
    const onConfirm = vi.fn()
    renderWithProviders(
      <ConfirmDialog
        opened
        title="Titre"
        confirmLabel="Valider"
        confirmDisabled
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    )

    const confirm = screen.getByRole('button', { name: 'Valider' })
    await userEvent.click(confirm)

    expect(confirm).toBeDisabled()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it("ne se quitte que par la confirmation quand elle n'est pas fermable : ni Annuler, ni Échap", async () => {
    const onCancel = vi.fn()
    renderWithProviders(
      <ConfirmDialog
        opened
        dismissible={false}
        title="Titre"
        confirmLabel="Fermer"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    )

    await userEvent.keyboard('{Escape}')

    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument()
    expect(onCancel).not.toHaveBeenCalled()
  })

  describe('Entrée dans un champ', () => {
    const open = (over: { confirmDisabled?: boolean; loading?: boolean } = {}) => {
      const onConfirm = vi.fn()
      renderWithProviders(
        <ConfirmDialog
          opened
          title="Titre"
          confirmLabel="Valider"
          onConfirm={onConfirm}
          onCancel={vi.fn()}
          {...over}
        >
          <input aria-label="Nom" />
          <input
            type="checkbox"
            aria-label="Case"
          />
          <textarea aria-label="Texte long" />
          <form>
            <input aria-label="Dans un formulaire" />
          </form>
          <div
            role="dialog"
            aria-label="Sélecteur ouvert"
          >
            <input aria-label="Recherche du sélecteur" />
          </div>
          <input
            role="combobox"
            aria-label="Liste"
            aria-expanded="true"
            aria-controls="liste-ouverte"
          />
        </ConfirmDialog>,
      )

      return onConfirm
    }

    it('confirme depuis un champ à une ligne', async () => {
      const onConfirm = open()

      await userEvent.type(screen.getByLabelText('Nom'), 'abc{Enter}')

      expect(onConfirm).toHaveBeenCalledTimes(1)
    })

    it.each(['Texte long', 'Dans un formulaire', 'Recherche du sélecteur', 'Liste', 'Case'])(
      'ne confirme pas depuis « %s »',
      async (name) => {
        const onConfirm = open()

        await userEvent.type(screen.getByLabelText(name), '{Enter}')

        expect(onConfirm).not.toHaveBeenCalled()
      },
    )

    it('ne confirme pas quand la confirmation est inactive ou en cours', async () => {
      const disabled = open({ confirmDisabled: true })
      await userEvent.type(screen.getByLabelText('Nom'), '{Enter}')
      expect(disabled).not.toHaveBeenCalled()
    })

    it('ne confirme pas avec Maj+Entrée', async () => {
      const onConfirm = open()

      await userEvent.type(screen.getByLabelText('Nom'), '{Shift>}{Enter}{/Shift}')

      expect(onConfirm).not.toHaveBeenCalled()
    })
  })
})
