import { MemoryRouter } from 'react-router'
import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { PageTitleEditor } from '@/pages/spaces/page/PageTitleEditor'

vi.mock('@/hooks/spaces/usePageMutations', () => ({
  usePageMutations: () => ({ update: { mutate: vi.fn(), reset: vi.fn(), isError: false } }),
}))

const show = (state: unknown): void => {
  render(
    <MantineProvider>
      <MemoryRouter initialEntries={[{ pathname: '/espaces/WIKI/pages/p1', state }]}>
        <PageTitleEditor
          pageId="p1"
          title="Accueil"
          canEdit
        />
      </MemoryRouter>
    </MantineProvider>,
  )
}

describe('PageTitleEditor', () => {
  it("s'ouvre sur le champ, le focus dedans, pour une page qu'on vient de créer", () => {
    show({ focusTitle: true })

    expect(screen.getByRole('textbox', { name: 'Titre de la page' })).toHaveFocus()
  })

  it('montre le titre sans champ ouvert sur une page ouverte autrement', () => {
    show(null)

    expect(screen.queryByRole('textbox', { name: 'Titre de la page' })).toBeNull()
    expect(screen.getByRole('button', { name: /Modifier le titre/ })).toBeInTheDocument()
  })
})
