import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RecoveryCodeGrid } from '@/components/ui/molecules/security/RecoveryCodeGrid'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const CODES: string[] = ['aaaaa-bbbbb', 'ccccc-ddddd', 'eeeee-fffff']
const LABELS = { copy: 'Copier', copied: 'Copié', download: 'Télécharger', list: 'Codes' }

const renderGrid = (): void => {
  renderWithProviders(
    <RecoveryCodeGrid
      codes={CODES}
      labels={LABELS}
      fileName="codes.txt"
      fileHeader="Codes de secours"
    />,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('RecoveryCodeGrid', () => {
  it('numérote les codes dans une liste nommée', () => {
    renderGrid()

    const items = within(screen.getByRole('list', { name: 'Codes' })).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('01aaaaa-bbbbb')
    expect(items[2]).toHaveTextContent('03eeeee-fffff')
  })

  it('copie les codes, un par ligne, puis confirme', async () => {
    const user = userEvent.setup()
    renderGrid()

    await user.click(screen.getByRole('button', { name: 'Copier' }))

    expect(await screen.findByRole('button', { name: 'Copié' })).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe(CODES.join('\n'))
  })

  it('télécharge un fichier texte nommé, avec son en-tête', async () => {
    const createObjectURL = vi.fn((_blob: Blob): string => 'blob:codes')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation((): void => undefined)
    renderGrid()

    await userEvent.click(screen.getByRole('button', { name: 'Télécharger' }))

    const blob = createObjectURL.mock.calls[0]?.[0] as Blob
    expect(await blob.text()).toBe(`Codes de secours\n\n${CODES.join('\n')}\n`)
    expect(click).toHaveBeenCalledOnce()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:codes')
    click.mockRestore()
  })
})
