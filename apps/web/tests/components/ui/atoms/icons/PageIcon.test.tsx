import { PAGE_ICONS } from '@jalon/shared'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import {
  DEFAULT_FOLDER_OPEN_PATH,
  DEFAULT_FOLDER_PATH,
  DEFAULT_PAGE_PATH,
  PAGE_ICON_PATHS,
} from '@/components/ui/atoms/constants/pageIcon.constants'
import { PageIcon } from '@/components/ui/atoms/icons/PageIcon'

const pathOf = (container: HTMLElement): string | null =>
  container.querySelector('path')?.getAttribute('d') ?? null

describe('PageIcon', () => {
  it('dessine un tracé pour chaque nom du catalogue', () => {
    for (const name of PAGE_ICONS) {
      expect(PAGE_ICON_PATHS[name], name).toMatch(/^M/)
    }
  })

  it("prend l'icône par défaut du genre : page, dossier fermé, dossier ouvert", () => {
    expect(pathOf(render(<PageIcon kind="page" />).container)).toBe(DEFAULT_PAGE_PATH)
    expect(pathOf(render(<PageIcon kind="folder" />).container)).toBe(DEFAULT_FOLDER_PATH)
    expect(
      pathOf(
        render(
          <PageIcon
            kind="folder"
            open
          />,
        ).container,
      ),
    ).toBe(DEFAULT_FOLDER_OPEN_PATH)
  })

  it("préfère l'icône choisie à celle du genre, et reste décorative", () => {
    const { container } = render(
      <PageIcon
        kind="folder"
        icon="rocket"
        color="ok"
      />,
    )

    expect(pathOf(container)).toBe(PAGE_ICON_PATHS.rocket)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('svg')?.getAttribute('class')).toMatch(/ok/)
  })
})
