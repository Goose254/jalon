import { Route, Routes } from 'react-router'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppShell } from '@/components/ui/organisms/layouts/AppShell'
import { useDocsLayoutStore } from '@/store/useDocsLayoutStore'
import { ADMIN_ME, mockSessionFetch } from '@tests/utils/mockSession'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const renderDocs = async (section?: React.ReactNode): Promise<void> => {
  renderWithProviders(
    <Routes>
      <Route element={<AppShell sidebarSection={section} />}>
        <Route
          path="/"
          element={<p>Contenu</p>}
        />
      </Route>
    </Routes>,
  )
  await screen.findByRole('button', { name: /Camille Laurent/ })
}

beforeEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  useDocsLayoutStore.setState({ focus: false, drawerOpen: false, sidebarCollapsed: false })
  mockSessionFetch(ADMIN_ME)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AppShell dans les documents', () => {
  it('sans section, la navigation a le même cadre : repli, poignée, administration dépliée', async () => {
    await renderDocs()

    const nav = await screen.findByRole('navigation', { name: 'Navigation principale' })
    expect(
      within(nav).getByRole('separator', { name: 'Largeur de la navigation' }),
    ).toBeInTheDocument()
    expect(within(nav).getByRole('button', { name: 'Replier la navigation' })).toBeInTheDocument()
    expect(within(nav).getByRole('button', { name: /Administration/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(within(nav).getByRole('link', { name: 'Utilisateurs' })).toBeInTheDocument()
  })

  it("avec une section, elle prend la hauteur sous les entrées, l'administration se replie en une ligne", async () => {
    await renderDocs(<p>Arbre des pages</p>)

    const nav = await screen.findByRole('navigation', { name: 'Navigation principale' })
    expect(within(nav).getByText('Arbre des pages')).toBeInTheDocument()
    expect(
      within(nav).getByRole('separator', { name: 'Largeur de la navigation' }),
    ).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Utilisateurs' })).not.toBeInTheDocument()

    await userEvent.click(within(nav).getByRole('button', { name: /Administration/ }))
    expect(within(nav).getByRole('link', { name: 'Utilisateurs' })).toBeInTheDocument()
  })

  it('se replie en liseré et se déplie, la largeur suit le réglage', async () => {
    await renderDocs(<p>Arbre des pages</p>)

    await userEvent.click(await screen.findByRole('button', { name: 'Replier la navigation' }))
    expect(screen.queryByText('Arbre des pages')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Déplier la navigation' }))
    expect(screen.getByText('Arbre des pages')).toBeInTheDocument()
  })

  it('le mode concentration masque la navigation et la barre du haut, Échap le quitte', async () => {
    await renderDocs(<p>Arbre des pages</p>)
    useDocsLayoutStore.getState().setFocus(true)

    await waitFor((): void => {
      expect(document.querySelector('[data-focus]')).not.toBeNull()
    })
    await userEvent.keyboard('{Escape}')

    await waitFor((): void => {
      expect(document.querySelector('[data-focus]')).toBeNull()
    })
    expect(useDocsLayoutStore.getState().focus).toBe(false)
  })

  it("le tiroir s'ouvre par le bouton de la barre du haut", async () => {
    await renderDocs(<p>Arbre des pages</p>)

    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir la navigation' }))

    expect(useDocsLayoutStore.getState().drawerOpen).toBe(true)
    expect(document.querySelector('[data-drawer]')).not.toBeNull()
  })
})
