import { describe, expect, it } from 'vitest'

import { PathLoader } from '@/components/ui/atoms/brand/loaders/PathLoader'
import { PATH_TRAIL } from '@/components/ui/atoms/constants/brand.constants'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('PathLoader', () => {
  it('plante trois piquets le long du chemin pointillé, chacun avec son masque', () => {
    const { container } = renderWithProviders(<PathLoader />)

    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg?.querySelector(`path[d="${PATH_TRAIL}"]`)).not.toBeNull()
    const ids = Array.from(container.querySelectorAll('clipPath')).map((clip) => clip.id)
    expect(new Set(ids).size).toBe(3)
  })

  it('garde les proportions du dessin', () => {
    const { container } = renderWithProviders(<PathLoader width={100} />)

    expect(container.querySelector('svg')).toHaveAttribute('height', '60')
  })
})
