import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { AdminGrantsPage } from '@/pages/admin/grants/AdminGrantsPage'
import { BINDING_GROUP, BINDING_USER } from '@tests/utils/authzFixtures'
import { callsTo, mockApi, restoreApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const routes = (): Record<string, MockHandler> => ({
  'GET /api/admin/grants': () => ({ body: { grants: [BINDING_USER, BINDING_GROUP] } }),
})

afterEach(restoreApi)

describe('AdminGrantsPage', () => {
  it("montre le détenteur, le rôle en français, et l'effectif des groupes", async () => {
    mockApi(routes())
    renderWithProviders(<AdminGrantsPage />)

    const table = await screen.findByRole('table', { name: "Rôles d'instance accordés" })
    const person = within(table).getByRole('row', { name: /Sam Durand/ })
    expect(within(person).getByText("Administrateur de l'instance")).toBeInTheDocument()
    const group = within(table).getByRole('row', { name: /Equipe projet/ })
    expect(within(group).getByText('Groupe')).toBeInTheDocument()
    expect(within(group).getByText('12 membres héritent de ce rôle')).toBeInTheDocument()
  })

  it('filtre par type de détenteur', async () => {
    const user = userEvent.setup()
    mockApi(routes())
    renderWithProviders(<AdminGrantsPage />)
    await screen.findByRole('table', { name: "Rôles d'instance accordés" })

    await user.click(screen.getByRole('radio', { name: /Groupes/ }))

    expect(screen.queryByText('Sam Durand')).toBeNull()
    expect(screen.getByText('Equipe projet')).toBeInTheDocument()
  })

  it('retire un accord après confirmation', async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi({
      ...routes(),
      'DELETE /api/admin/grants/b-group': () => ({ status: 204 }),
    })
    renderWithProviders(<AdminGrantsPage />)

    await user.click(
      await screen.findByRole('button', {
        name: "Retirer le rôle Administrateur de l'instance à Equipe projet",
      }),
    )
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/Les membres du groupe perdent ce rôle/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Retirer' }))

    await waitFor(() =>
      expect(callsTo(fetchMock, 'DELETE /api/admin/grants/b-group')).toHaveLength(1),
    )
  })

  it('explique le refus last_admin au retrait', async () => {
    const user = userEvent.setup()
    mockApi({
      ...routes(),
      'DELETE /api/admin/grants/b-user': () => ({
        status: 409,
        body: { statusCode: 409, reason: 'last_admin' },
      }),
    })
    renderWithProviders(<AdminGrantsPage />)

    await user.click(
      await screen.findByRole('button', {
        name: "Retirer le rôle Administrateur de l'instance à Sam Durand",
      }),
    )
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Retirer' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('dernier administrateur')
  })
})
