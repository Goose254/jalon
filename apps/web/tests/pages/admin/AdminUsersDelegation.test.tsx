import { screen, waitFor, within } from '@testing-library/react'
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

describe("identité d'un compte : prénom, nom, intitulé et adresse", () => {
  const routes = (me: object): Record<string, MockHandler> => ({
    'GET /api/auth/me': () => ({ body: me }),
    'GET /api/admin/users': () => ({ body: { users: ALL_USERS, counts: COUNTS } }),
    'GET /api/admin/access-requests': () => ({ body: { requests: [] } }),
    [`GET /api/admin/users/${USER_ACTIVE.id}`]: () => ({ body: detailOf(USER_ACTIVE) }),
    [`GET /api/admin/users/${USER_SELF.id}`]: () => ({ body: detailOf(USER_SELF) }),
  })

  it("montre le prénom, le nom et l'intitulé, et laisse l'administrateur les corriger avec l'adresse", async () => {
    const user = userEvent.setup()
    const sent: unknown[] = []
    mockApi({
      ...routes(SELF_ME),
      [`PATCH /api/admin/users/${USER_ACTIVE.id}/profile`]: (_url, body) => {
        sent.push(body)

        return { body: { ...USER_ACTIVE, firstName: 'Samuel', jobTitle: 'Comptable' } }
      },
    })
    renderWithProviders(<AdminUsersPage />)

    await user.click(await screen.findByText('Sam Durand'))
    const panel = await screen.findByRole('dialog', { name: "Détail de l'utilisateur" })
    expect(await within(panel).findByText('Sam')).toBeVisible()
    expect(within(panel).getByText('Durand')).toBeVisible()

    await user.click(within(panel).getByRole('button', { name: 'Modifier' }))
    const first = within(panel).getByLabelText('Prénom')
    await user.clear(first)
    await user.type(first, 'Samuel')
    await user.type(within(panel).getByLabelText('Intitulé de poste'), 'Comptable')
    const mail = within(panel).getByLabelText('Adresse e-mail')
    await user.clear(mail)
    await user.type(mail, 'samuel@example.com')
    await user.click(within(panel).getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toEqual({
      firstName: 'Samuel',
      jobTitle: 'Comptable',
      email: 'samuel@example.com',
    })
  })

  it("grise la modification d'un compte administrateur sans toutes les clés d'instance, et dit pourquoi", async () => {
    const user = userEvent.setup()
    mockApi(routes(HELPDESK_ME))
    renderWithProviders(<AdminUsersPage />)

    await user.click(await screen.findByText('Ada Admin'))
    const panel = await screen.findByRole('dialog', { name: "Détail de l'utilisateur" })

    expect(await within(panel).findByText(/ne se modifie qu'avec toutes les clés/)).toBeVisible()
    expect(within(panel).getByRole('button', { name: 'Modifier' })).toBeDisabled()
  })

  it('annonce une adresse prise (409) sans quitter le formulaire', async () => {
    const user = userEvent.setup()
    mockApi({
      ...routes(SELF_ME),
      [`PATCH /api/admin/users/${USER_ACTIVE.id}/profile`]: () => ({ status: 409, body: {} }),
    })
    renderWithProviders(<AdminUsersPage />)

    await user.click(await screen.findByText('Sam Durand'))
    const panel = await screen.findByRole('dialog', { name: "Détail de l'utilisateur" })
    await user.click(await within(panel).findByRole('button', { name: 'Modifier' }))
    const mail = within(panel).getByLabelText('Adresse e-mail')
    await user.clear(mail)
    await user.type(mail, 'prise@example.com')
    await user.click(within(panel).getByRole('button', { name: 'Enregistrer' }))

    expect(await within(panel).findByText("Cette adresse n'est pas disponible.")).toBeVisible()
    expect(within(panel).getByLabelText('Prénom')).toBeVisible()
  })
})
