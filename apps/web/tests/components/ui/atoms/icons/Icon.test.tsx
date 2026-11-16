import { describe, expect, it } from 'vitest'

import { ICON_PATHS } from '@/components/ui/atoms/constants/icon.constants'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('Icon', () => {
  it("dessine le tracé de l'icône, masqué aux lecteurs d'écran", () => {
    const { container } = renderWithProviders(<Icon name="search" />)

    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg?.querySelector('path')).toHaveAttribute('d', ICON_PATHS.search)
  })
})
