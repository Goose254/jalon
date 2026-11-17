import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { AdminRolesPage } from '@/pages/admin/roles/AdminRolesPage'
import { CATALOGUE, ROLES } from '@tests/utils/authzFixtures'
import { callsTo, mockApi, restoreApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const routes = (): Record<string, MockHandler> => ({
  'GET /api/admin/roles': () => ({ body: { roles: ROLES } }),
  'GET /api/admin/permissions': () => ({ body: { areas: CATALOGUE } }),
})

afterEach(restoreApi)

const openProjectRole = async (name: RegExp): Promise<ReturnType<typeof userEvent.setup>> => {
  const user = userEvent.setup()
  await user.click(await screen.findByRole('tab', { name: 'Rôles de projet' }))
  await user.click(await screen.findByRole('row', { name }))

  return user
}

describe('AdminRolesPage', () => {
  it('liste les rôles de chaque portée, rôles système par leur nom français', async () => {
    mockApi(routes())
    const user = userEvent.setup()
    renderWithProviders(<AdminRolesPage />)

    const instance = await screen.findByRole('table', { name: "Rôles d'instance" })
    expect(within(instance).getByText("Administrateur de l'instance")).toBeInTheDocument()
    expect(within(instance).getByText('Système')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Rôles de projet' }))
    const project = await screen.findByRole('table', { name: 'Rôles de projet' })
    expect(within(project).getByText('Lecteur')).toBeInTheDocument()
    expect(within(project).getByText('Relecteur')).toBeInTheDocument()
    expect(within(project).getByText('2 permissions')).toBeInTheDocument()
    expect(within(project).getByText('3 accords')).toBeInTheDocument()
  })

  it('montre « accès refusé » quand le serveur répond 403', async () => {
    mockApi({ ...routes(), 'GET /api/admin/roles': () => ({ status: 403 }) })
    renderWithProviders(<AdminRolesPage />)

    expect(await screen.findByRole('heading', { name: 'Accès refusé' })).toBeInTheDocument()
  })

  it('ouvre un rôle système en lecture seule avec de quoi le dupliquer', async () => {
    mockApi(routes())
    renderWithProviders(<AdminRolesPage />)
    await openProjectRole(/Lecteur/)

    const panel = await screen.findByRole('dialog', { name: 'Éditeur de rôle' })
    expect(within(panel).getByText(/Rôle système/)).toBeInTheDocument()
    expect(
      await within(panel).findByRole('checkbox', { name: /Consulter le projet/ }),
    ).toBeDisabled()
    expect(within(panel).getByRole('button', { name: 'Dupliquer' })).toBeInTheDocument()
  })

  it('ne propose que les clés valides pour la portée et garde une clé inconnue sous son nom brut', async () => {
    mockApi(routes())
    renderWithProviders(<AdminRolesPage />)
    await openProjectRole(/Relecteur/)

    const panel = await screen.findByRole('dialog', { name: 'Éditeur de rôle' })
    expect(
      await within(panel).findByRole('checkbox', { name: /issue\.future/ }),
    ).toBeInTheDocument()
    expect(within(panel).queryByRole('checkbox', { name: /instance\.roles\.manage/ })).toBeNull()
    expect(within(panel).getByRole('group', { name: /Tickets/ })).toHaveTextContent('1 sur 2')
  })

  it('résume les changements puis envoie les clés au serveur', async () => {
    const fetchMock = mockApi({
      ...routes(),
      'PATCH /api/admin/roles/role-custom': (_url, body) => ({
        body: { ...ROLES[1], keys: (body as { keys: string[] }).keys },
      }),
    })
    renderWithProviders(<AdminRolesPage />)
    const user = await openProjectRole(/Relecteur/)

    const panel = await screen.findByRole('dialog', { name: 'Éditeur de rôle' })
    await user.click(await within(panel).findByRole('checkbox', { name: /issue\.future/ }))
    await user.click(within(panel).getByRole('checkbox', { name: /Créer des tickets/ }))

    const summary = within(panel).getByRole('region', { name: 'Changements à enregistrer' })
    expect(within(summary).getByText('Permission ajoutée')).toBeInTheDocument()
    expect(within(summary).getByText('issue.future')).toBeInTheDocument()
    expect(within(summary).getByText('Permission retirée')).toBeInTheDocument()
    expect(within(summary).getByText('Créer des tickets')).toBeInTheDocument()

    await user.click(within(panel).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(callsTo(fetchMock, 'PATCH /api/admin/roles/role-custom')).toHaveLength(1),
    )
    const sent = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')?.[1]
    expect(JSON.parse(sent.body)).toEqual({ keys: ['project.read', 'issue.future'] })
  })
})
