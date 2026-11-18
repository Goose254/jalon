import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SecretReveal } from '@/components/ui/molecules/security/SecretReveal'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const LABELS = {
  field: 'Valeur du jeton',
  warning: 'Copiez ce jeton maintenant.',
  copy: 'Copier',
  copied: 'Copié',
  unavailable: 'Copie indisponible.',
  acknowledge: "J'ai copié le jeton",
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('SecretReveal', () => {
  it('montre la valeur dans un champ en lecture seule avec son avertissement', () => {
    renderWithProviders(
      <SecretReveal
        value="jln_exemple"
        labels={LABELS}
        acknowledged={false}
        onAcknowledge={vi.fn()}
      />,
    )

    const field = screen.getByRole('textbox', { name: 'Valeur du jeton' })
    expect(field).toHaveValue('jln_exemple')
    expect(field).toHaveAttribute('readonly')
    expect(screen.getByText('Copiez ce jeton maintenant.')).toBeInTheDocument()
  })

  it('copie la valeur par le presse-papiers', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <SecretReveal
        value="jln_exemple"
        labels={LABELS}
        acknowledged={false}
        onAcknowledge={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Copier' }))

    expect(await screen.findByRole('button', { name: 'Copié' })).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe('jln_exemple')
  })

  it("dit que la copie n'est pas disponible quand le presse-papiers manque", async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <SecretReveal
        value="jln_exemple"
        labels={LABELS}
        acknowledged={false}
        onAcknowledge={vi.fn()}
      />,
    )
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined })

    await user.click(screen.getByRole('button', { name: 'Copier' }))

    expect(await screen.findByText('Copie indisponible.')).toBeInTheDocument()
  })

  it('transmet la confirmation de conservation', async () => {
    const onAcknowledge = vi.fn()
    renderWithProviders(
      <SecretReveal
        value="jln_exemple"
        labels={LABELS}
        acknowledged={false}
        onAcknowledge={onAcknowledge}
      />,
    )

    await userEvent.click(screen.getByLabelText("J'ai copié le jeton"))

    expect(onAcknowledge).toHaveBeenCalledWith(true)
  })

  it('ne laisse rien de la valeur dans le document une fois démonté', () => {
    const { unmount } = renderWithProviders(
      <SecretReveal
        value="jln_exemple"
        labels={LABELS}
        acknowledged
        onAcknowledge={vi.fn()}
      />,
    )

    unmount()

    expect(document.body.innerHTML).not.toContain('jln_exemple')
  })
})
