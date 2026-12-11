import { describe, expect, it } from 'vitest'

import { ProgressMeter } from '@/components/ui/molecules/meters/ProgressMeter'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const fillOf = (container: HTMLElement): HTMLElement =>
  container.querySelector('[aria-hidden="true"] > span') as HTMLElement

describe('ProgressMeter', () => {
  it("dessine la part atteinte, cachée aux lecteurs d'écran, dans la teinte demandée", () => {
    const { container } = renderWithProviders(
      <ProgressMeter
        value={30}
        max={120}
        tone="ok"
      />,
    )

    const track = container.querySelector('[aria-hidden="true"]') as HTMLElement
    expect(track.dataset['tone']).toBe('ok')
    expect(fillOf(container).style.width).toBe('25%')
  })

  it('reste pleine au-delà du maximum et vide sans maximum', () => {
    const over = renderWithProviders(
      <ProgressMeter
        value={150}
        max={120}
        tone="danger"
      />,
    )
    expect(fillOf(over.container).style.width).toBe('100%')

    const empty = renderWithProviders(
      <ProgressMeter
        value={30}
        max={0}
      />,
    )
    expect(fillOf(empty.container).style.width).toBe('0%')
  })
})
