import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { AdminProjectsPage } from '@/pages/admin/projects/AdminProjectsPage'
import { BINDING_USER, PROJECT_ALPHA, PROJECT_OLD } from '@tests/utils/authzFixtures'
import { mockApi, restoreApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const routes = (): Record<string, MockHandler> => ({
  'GET /api/admin/projects': () => ({ body: { projects: [PROJECT_ALPHA, PROJECT_OLD] } }),
})

afterEach(restoreApi)

describe('AdminProjectsPage', () => {
  it('liste les projets avec leur état et précise que le contenu reste invisible', async () => {
    mockApi(routes())
    renderWithProviders(<AdminProjectsPage />)

    expect(screen.getByText(/Leur contenu n'est pas visible d'ici/)).toBeInTheDocument()
    const table = await screen.findByRole('table', { name: "Projets de l'instance" })
    expect(within(table).getByText('ALPHA')).toBeInTheDocument()
    expect(within(table).getByText('Actif')).toBeInTheDocument()
    expect(within(table).getByText('Archivé')).toBeInTheDocument()
    expect(within(table).getByText('Aucun')).toBeInTheDocument()
  })

  it('filtre par clé ou par nom', async () => {
    const user = userEvent.setup()
    mockApi(routes())
    renderWithProviders(<AdminProjectsPage />)
    await screen.findByRole('table', { name: "Projets de l'instance" })

    await user.type(screen.getByRole('searchbox', { name: 'Rechercher un projet' }), 'oldie')

    expect(screen.queryByText('Projet Alpha')).toBeNull()
    expect(screen.getByText('Ancien projet')).toBeInTheDocument()
  })

  it("s'accorde l'accès : avertissement d'audit, puis lien vers le projet", async () => {
    const user = userEvent.setup()
    mockApi({
      ...routes(),
      'POST /api/admin/projects/p-alpha/self-grant': () => ({
        status: 201,
        body: { ...BINDING_USER, selfGranted: true },
      }),
    })
    renderWithProviders(<AdminProjectsPage />)

    await user.click(
      await screen.findByRole('button', { name: "M'accorder l'accès au projet Projet Alpha" }),
    )
    const dialog = await screen.findByRole('dialog', { name: "M'accorder l'accès au projet ALPHA" })
    expect(within(dialog).getByRole('status')).toHaveTextContent("journal d'audit")
    await user.click(within(dialog).getByRole('button', { name: "M'accorder l'accès" }))

    expect(
      await within(dialog).findByRole('link', { name: 'Ouvrir le projet ALPHA' }),
    ).toHaveAttribute('href', '/projets/p-alpha/tickets')
  })

  it('montre « accès refusé » sur un 403', async () => {
    mockApi({ ...routes(), 'GET /api/admin/projects': () => ({ status: 403 }) })
    renderWithProviders(<AdminProjectsPage />)

    expect(await screen.findByRole('heading', { name: 'Accès refusé' })).toBeInTheDocument()
  })
})
