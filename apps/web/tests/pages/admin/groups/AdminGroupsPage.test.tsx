import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { AdminGroupsPage } from '@/pages/admin/groups/AdminGroupsPage'
import { GROUP_DETAIL, GROUP_TEAM } from '@tests/utils/authzFixtures'
import { callsTo, mockApi, restoreApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const routes = (): Record<string, MockHandler> => ({
  'GET /api/admin/groups': () => ({ body: { groups: [GROUP_TEAM] } }),
  [`GET /api/admin/groups/${GROUP_TEAM.id}`]: () => ({ body: GROUP_DETAIL }),
})

afterEach(restoreApi)

describe('AdminGroupsPage', () => {
  it('liste les groupes avec leur effectif', async () => {
    mockApi(routes())
    renderWithProviders(<AdminGroupsPage />)

    const table = await screen.findByRole('table', { name: "Groupes de l'instance" })
    expect(within(table).getByText('Equipe projet')).toBeInTheDocument()
    expect(within(table).getByText('2 membres')).toBeInTheDocument()
  })

  it('montre un état vide, puis « accès refusé » sur un 403', async () => {
    mockApi({ ...routes(), 'GET /api/admin/groups': () => ({ body: { groups: [] } }) })
    const { unmount } = renderWithProviders(<AdminGroupsPage />)
    expect(await screen.findByText('Aucun groupe')).toBeInTheDocument()
    unmount()

    mockApi({ ...routes(), 'GET /api/admin/groups': () => ({ status: 403 }) })
    renderWithProviders(<AdminGroupsPage />)
    expect(await screen.findByRole('heading', { name: 'Accès refusé' })).toBeInTheDocument()
  })

  it('ouvre le panneau : membres, état des comptes non actifs, projet non visible', async () => {
    const user = userEvent.setup()
    mockApi(routes())
    renderWithProviders(<AdminGroupsPage />)

    await user.click(await screen.findByText('Equipe projet'))
    const panel = await screen.findByRole('dialog', { name: 'Détail du groupe' })
    expect(await within(panel).findByText('Sam Durand')).toBeInTheDocument()
    expect(within(panel).getByText('Invité')).toBeInTheDocument()
    expect(within(panel).getByText("Toute l'instance")).toBeInTheDocument()
    expect(within(panel).getByText('Projet non visible')).toBeInTheDocument()
  })

  it('retire un membre, puis explique le refus du dernier administrateur', async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi({
      ...routes(),
      [`DELETE /api/admin/groups/${GROUP_TEAM.id}/members/u-sam`]: () => ({ status: 204 }),
      [`DELETE /api/admin/groups/${GROUP_TEAM.id}/members/u-noa`]: () => ({
        status: 409,
        body: { statusCode: 409, reason: 'last_admin' },
      }),
    })
    renderWithProviders(<AdminGroupsPage />)
    await user.click(await screen.findByText('Equipe projet'))
    const panel = await screen.findByRole('dialog', { name: 'Détail du groupe' })

    await user.click(
      await within(panel).findByRole('button', { name: 'Retirer Sam Durand du groupe' }),
    )
    await waitFor(() =>
      expect(
        callsTo(fetchMock, `DELETE /api/admin/groups/${GROUP_TEAM.id}/members/u-sam`),
      ).toHaveLength(1),
    )

    await user.click(within(panel).getByRole('button', { name: 'Retirer Noa Invite du groupe' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('dernier administrateur')
  })

  it('refuse la suppression avec une explication quand le serveur répond last_admin', async () => {
    const user = userEvent.setup()
    mockApi({
      ...routes(),
      [`DELETE /api/admin/groups/${GROUP_TEAM.id}`]: () => ({
        status: 409,
        body: { statusCode: 409, reason: 'last_admin' },
      }),
    })
    renderWithProviders(<AdminGroupsPage />)
    await user.click(await screen.findByText('Equipe projet'))
    const panel = await screen.findByRole('dialog', { name: 'Détail du groupe' })

    await user.click(await within(panel).findByRole('button', { name: 'Supprimer le groupe' }))
    const dialog = await screen.findByRole('alertdialog', { name: /Supprimer le groupe/ })
    await user.click(within(dialog).getByRole('button', { name: 'Supprimer' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('dernier administrateur')
  })
})
