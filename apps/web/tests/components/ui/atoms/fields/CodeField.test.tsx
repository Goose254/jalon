import { useState, type ReactElement } from 'react'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { CodeField } from '@/components/ui/atoms/fields/CodeField'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const Harness = ({ onComplete }: { onComplete: (value: string) => void }): ReactElement => {
  const [value, setValue] = useState<string>('')

  return (
    <CodeField
      label="Code à six chiffres"
      value={value}
      onChange={setValue}
      onComplete={onComplete}
    />
  )
}

describe('CodeField', () => {
  it('affiche six cases dans un groupe nommé', () => {
    renderWithProviders(<Harness onComplete={vi.fn()} />)

    expect(screen.getByRole('group', { name: 'Code à six chiffres' })).toBeInTheDocument()
    expect(screen.getAllByRole('textbox', { name: 'Chiffre' })).toHaveLength(6)
  })

  it('accepte des chiffres seulement et signale le code complet', async () => {
    const onComplete = vi.fn()
    renderWithProviders(<Harness onComplete={onComplete} />)

    await userEvent.click(screen.getAllByRole('textbox')[0] as HTMLElement)
    await userEvent.keyboard('a12')
    expect(onComplete).not.toHaveBeenCalled()
    await userEvent.keyboard('3456')

    expect(onComplete).toHaveBeenCalledWith('123456')
  })

  it('marque les cases invalides sur erreur', () => {
    renderWithProviders(
      <CodeField
        label="Code"
        value=""
        onChange={vi.fn()}
        error
      />,
    )

    screen.getAllByRole('textbox').forEach((box: HTMLElement): void => {
      expect(box).toHaveAttribute('aria-invalid', 'true')
    })
  })
})
