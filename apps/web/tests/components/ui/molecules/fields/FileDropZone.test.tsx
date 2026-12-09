import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { FileDropZone } from '@/components/ui/molecules/fields/FileDropZone'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const file = (name: string): File => new File(['# Titre'], name, { type: 'text/markdown' })

describe('FileDropZone', () => {
  it('nomme le champ de fichiers, le garde au clavier et rend les fichiers choisis', async () => {
    const user = userEvent.setup()
    const onFiles = vi.fn()
    renderWithProviders(
      <FileDropZone
        label="Fichiers Markdown"
        hint="Déposez des fichiers ici"
        accept=".md"
        multiple
        onFiles={onFiles}
      />,
    )

    const input = screen.getByLabelText('Fichiers Markdown')
    expect(screen.getByText('Déposez des fichiers ici')).toBeInTheDocument()
    await user.tab()
    expect(input).toHaveFocus()
    await user.upload(input, [file('a.md'), file('b.md')])

    expect(onFiles).toHaveBeenCalledWith([expect.any(File), expect.any(File)])
    expect(onFiles.mock.calls[0]?.[0].map((one: File) => one.name)).toEqual(['a.md', 'b.md'])
  })

  it('rend les fichiers déposés', () => {
    const onFiles = vi.fn()
    renderWithProviders(
      <FileDropZone
        label="Fichiers"
        hint="Déposez"
        onFiles={onFiles}
      />,
    )

    fireEvent.drop(screen.getByText('Déposez'), { dataTransfer: { files: [file('c.md')] } })

    expect(onFiles).toHaveBeenCalledWith([expect.any(File)])
  })

  it('ignore le dépôt et désactive le champ quand la zone est inactive', () => {
    const onFiles = vi.fn()
    renderWithProviders(
      <FileDropZone
        label="Fichiers"
        hint="Déposez"
        disabled
        onFiles={onFiles}
      />,
    )

    fireEvent.drop(screen.getByText('Déposez'), { dataTransfer: { files: [file('d.md')] } })

    expect(onFiles).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Fichiers')).toBeDisabled()
  })
})
