import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ResizeHandle } from '@/components/ui/molecules/navigation/ResizeHandle'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const setup = (): { onChange: ReturnType<typeof vi.fn>; onReset: ReturnType<typeof vi.fn> } => {
  const onChange = vi.fn()
  const onReset = vi.fn()
  renderWithProviders(
    <ResizeHandle
      value={300}
      min={220}
      max={480}
      label="Largeur"
      onChange={onChange}
      onReset={onReset}
    />,
  )

  return { onChange, onReset }
}

describe('ResizeHandle', () => {
  it('est un séparateur vertical qui dit sa valeur et ses bornes', () => {
    setup()
    const handle = screen.getByRole('separator', { name: 'Largeur' })

    expect(handle).toHaveAttribute('aria-orientation', 'vertical')
    expect(handle).toHaveAttribute('aria-valuenow', '300')
    expect(handle).toHaveAttribute('aria-valuemin', '220')
    expect(handle).toHaveAttribute('aria-valuemax', '480')
  })

  it('se règle aux flèches, va aux bornes avec Début et Fin, et se remet à zéro avec Entrée', async () => {
    const { onChange, onReset } = setup()
    screen.getByRole('separator').focus()

    await userEvent.keyboard('{ArrowRight}')
    await userEvent.keyboard('{ArrowLeft}')
    await userEvent.keyboard('{Home}')
    await userEvent.keyboard('{End}')
    await userEvent.keyboard('{Enter}')

    expect(onChange.mock.calls.map((call) => call[0])).toEqual([316, 284, 220, 480])
    expect(onReset).toHaveBeenCalledOnce()
  })

  it('suit le pointeur depuis son point de départ et se remet à zéro au double clic', () => {
    const { onChange, onReset } = setup()
    const handle = screen.getByRole('separator')
    handle.setPointerCapture = vi.fn()

    fireEvent.pointerDown(handle, { clientX: 300, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientX: 340, pointerId: 1 })
    fireEvent.pointerUp(handle, { pointerId: 1 })
    fireEvent.pointerMove(handle, { clientX: 400, pointerId: 1 })
    fireEvent.doubleClick(handle)

    expect(onChange.mock.calls.map((call) => call[0])).toEqual([340])
    expect(onReset).toHaveBeenCalledOnce()
  })
})
