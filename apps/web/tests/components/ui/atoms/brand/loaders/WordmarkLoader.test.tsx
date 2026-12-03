import { describe, expect, it } from 'vitest'

import { WordmarkLoader } from '@/components/ui/atoms/brand/loaders/WordmarkLoader'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('WordmarkLoader', () => {
  it("montre le logotype et la règle rayée, cachés aux lecteurs d'écran", () => {
    const { container } = renderWithProviders(<WordmarkLoader />)

    const root = container.querySelector('[data-loader="wordmark"]')
    expect(root).toHaveAttribute('aria-hidden', 'true')
    expect(root).toHaveTextContent('ȷalon')
    expect(root?.children).toHaveLength(2)
  })
})
