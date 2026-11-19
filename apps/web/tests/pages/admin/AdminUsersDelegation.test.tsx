import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { AdminUsersPage } from '@/pages/admin/AdminUsersPage'
import { useAuthStore } from '@/store/useAuthStore'
import {
  ALL_USERS,
  COUNTS,
  SELF_ME,
  USER_ACTIVE,
  USER_SELF,
  detailOf,
} from '@tests/utils/adminFixtures'
import { mockApi, restoreApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const HELPDESK_ME = {
  ...SELF_ME,
  id: '00000000-0000-4000-8000-0000000000aa',
  isInstanceAdmin: false,
  instancePermissions: ['instance.users.manage'],
}

const helpdeskRoutes = (): Record<string, MockHandler> => ({
  'GET /api/auth/me': () => ({ body: HELPDESK_ME }),
  'GET /api/admin/users': () => ({ body: { users: ALL_USERS, counts: COUNTS } }),
  'GET /api/admin/access-requests': () => ({ body: { requests: [] } }),
  [`GET /api/admin/users/${USER_ACTIVE.id}`]: () => ({ body: detailOf(USER_ACTIVE) }),
  [`GET /api/admin/users/${USER_SELF.id}`]: () => ({ body: detailOf(USER_SELF) }),
})

afterEach(() => {
  restoreApi()
  useAuthStore.getState().clear()
})

describe("administration des comptes sans toutes les clés d'instance", () => {
  it("cache l'interrupteur d'administrateur et les actions sur un administrateur", async () => {
    const user = userEvent.setup()
    mockApi(helpdeskRoutes())
    renderWithProviders(<AdminUsersPage />)

    await user.click(await screen.findByText('Ada Admin'))
    const panel = await screen.findByRole('dialog', { name: "Détail de l'utilisateur" })

    expect(
      await within(panel).findByText(/seule une personne qui détient toutes/),
    ).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: /administrateur/ })).toBeNull()
    expect(within(panel).queryByRole('button', { name: 'Désactiver le compte' })).toBeNull()
    expect(within(panel).queryByRole('button', { name: /Révoquer/ })).toBeNull()
  })

  it('garde les actions ordinaires sur un compte ordinaire, sans le rôle administrateur', async () => {
    const user = userEvent.setup()
    mockApi(helpdeskRoutes())
    renderWithProviders(<AdminUsersPage />)

    await user.click(await screen.findByText('Sam Durand'))
    const panel = await screen.findByRole('dialog', { name: "Détail de l'utilisateur" })

    expect(await within(panel).findByRole('button', { name: 'Désactiver le compte' })).toBeEnabled()
    expect(within(panel).queryByRole('button', { name: 'Nommer administrateur' })).toBeNull()
  })

  it("n'offre pas l'option administrateur à l'invitation", async () => {
    const user = userEvent.setup()
    mockApi(helpdeskRoutes())
    renderWithProviders(<AdminUsersPage />)

    useAuthStore.getState().setUser(HELPDESK_ME as never)
    await user.click(await screen.findByRole('button', { name: 'Inviter' }))
    const dialog = await screen.findByRole('dialog', { name: 'Inviter un utilisateur' })

    expect(within(dialog).getByRole('textbox')).toBeInTheDocument()
    expect(within(dialog).queryByText('Administrateur')).toBeNull()
  })
})
