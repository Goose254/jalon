import { Route, Routes } from 'react-router'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { GlobalSearch } from '@/components/ui/organisms/layouts/shell/search/GlobalSearch'
import { mockApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const renderCollapsed = (): void => {
  mockApi({ 'GET /api/search': () => ({ body: { results: [] } }) })
  renderWithProviders(
    <Routes>
      <Route
        path="*"
        element={
          <>
            <GlobalSearch collapsed />
            <button type="button">Autre</button>
          </>
        }
      />
    </Routes>,
  )
}

const trigger = (): HTMLElement =>
  screen.getByRole('button', { name: 'Rechercher dans les tickets et les pages' })

const field = (): HTMLElement =>
  screen.getByRole('combobox', { name: 'Rechercher dans les tickets et les pages' })

describe('GlobalSearch replié', () => {
  it('montre un bouton nommé, avec le raccourci et une infobulle, et cache le champ', () => {
    renderCollapsed()

    expect(trigger()).toHaveAttribute('aria-keyshortcuts', '/')
    expect(trigger()).toHaveAttribute('title', 'Rechercher un ticket ou une page (touche /)')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('ouvre le champ avec le focus dedans au clic et à la touche Entrée', async () => {
    renderCollapsed()

    await userEvent.click(trigger())
    expect(field()).toHaveFocus()

    await userEvent.keyboard('{Escape}')
    expect(trigger()).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(field()).toHaveFocus()
  })

  it('la touche / ouvre le champ hors d un champ', async () => {
    renderCollapsed()

    await userEvent.keyboard('/')

    expect(field()).toHaveFocus()
  })

  it('Échap referme le champ et rend le focus au bouton', async () => {
    renderCollapsed()
    await userEvent.click(trigger())
    await userEvent.type(field(), 'abc')

    await userEvent.keyboard('{Escape}')

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(trigger()).toHaveFocus()
  })

  it('la sortie du bloc referme le champ', async () => {
    renderCollapsed()
    await userEvent.click(trigger())

    await userEvent.click(screen.getByRole('button', { name: 'Autre' }))

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })
})
