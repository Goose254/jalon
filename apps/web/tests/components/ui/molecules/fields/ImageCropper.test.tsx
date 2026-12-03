import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ImageCropper } from '@/components/ui/molecules/fields/ImageCropper'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const renderCropper = (onChange: (rect: unknown) => void): void => {
  renderWithProviders(
    <ImageCropper
      src="data:image/png;base64,AAAA"
      width={400}
      height={400}
      label="Cadrage"
      zoomLabel="Zoom"
      hint="Déplacez l'image."
      onChange={onChange}
    />,
  )
}

describe('ImageCropper', () => {
  it("annonce le cadrage de départ : tout le carré de l'image", () => {
    const onChange = vi.fn()
    renderCropper(onChange)

    const last = onChange.mock.calls.at(-1)?.[0] as { size: number }
    expect(last.size).toBeGreaterThan(0)
    expect(screen.getByRole('application', { name: 'Cadrage' })).toHaveAccessibleDescription(
      "Déplacez l'image.",
    )
  })

  it('le zoom rétrécit la partie montrée, et un zoom au maximum la limite au quart', () => {
    const onChange = vi.fn()
    renderCropper(onChange)
    const start = (onChange.mock.calls.at(-1)?.[0] as { size: number }).size

    fireEvent.change(screen.getByLabelText('Zoom'), { target: { value: '2' } })
    const doubled = (onChange.mock.calls.at(-1)?.[0] as { size: number }).size
    fireEvent.change(screen.getByLabelText('Zoom'), { target: { value: '9' } })
    const capped = (onChange.mock.calls.at(-1)?.[0] as { size: number }).size

    expect(doubled).toBeCloseTo(start / 2)
    expect(capped).toBeCloseTo(start / 4)
  })

  it("les flèches déplacent le cadre une fois zoomé, sans jamais sortir de l'image", () => {
    const onChange = vi.fn()
    renderCropper(onChange)
    fireEvent.change(screen.getByLabelText('Zoom'), { target: { value: '2' } })
    const frame = screen.getByRole('application', { name: 'Cadrage' })
    const before = onChange.mock.calls.at(-1)?.[0] as { x: number; y: number; size: number }

    fireEvent.keyDown(frame, { key: 'ArrowRight' })
    const after = onChange.mock.calls.at(-1)?.[0] as { x: number; y: number; size: number }
    for (let step = 0; step < 100; step += 1) {
      fireEvent.keyDown(frame, { key: 'ArrowRight' })
    }
    const edge = onChange.mock.calls.at(-1)?.[0] as { x: number; y: number; size: number }

    expect(after.x).toBeGreaterThan(before.x)
    expect(edge.x + edge.size).toBeLessThanOrEqual(400.0001)
  })
})
