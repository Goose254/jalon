import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { AdminUsersPage } from '@/pages/admin/AdminUsersPage'
import { useAuthStore } from '@/store/useAuthStore'
import {
  ALL_USERS,
  COUNTS,
  PENDING_REQUEST,
  SELF_ME,
  USER_ACTIVE,
  USER_SELF,
  detailOf,
} from '@tests/utils/adminFixtures'
import { callsTo, mockApi, restoreApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const baseRoutes = (): Record<string, MockHandler> => ({
  'GET /api/auth/me': () => ({ body: SELF_ME }),
  'GET /api/admin/users': () => ({ body: { users: ALL_USERS, counts: COUNTS } }),
  'GET /api/admin/access-requests': () => ({ body: { requests: [PENDING_REQUEST] } }),
  [`GET /api/admin/users/${USER_ACTIVE.id}`]: () => ({ body: detailOf(USER_ACTIVE) }),
  [`GET /api/admin/users/${USER_SELF.id}`]: () => ({ body: detailOf(USER_SELF) }),
})

afterEach(() => {
  restoreApi()
  useAuthStore.getState().clear()
})

describe('AdminUsersPage', () => {
  it('affiche la liste, les compteurs de statut et le nombre de demandes en attente', async () => {
    mockApi(baseRoutes())
    renderWithProviders(<AdminUsersPage />)

    const table = await screen.findByRole('table', { name: "Utilisateurs de l'instance" })
    expect(within(table).getByText('Sam Durand')).toBeInTheDocument()
    expect(within(table).getByText('Désactivé')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Actifs\s*2/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Demandes d'accès\s*1/ })).toBeInTheDocument()
  })

  it("envoie le statut choisi et la recherche différée à l'API", async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi(baseRoutes())
    renderWithProviders(<AdminUsersPage />)
    await screen.findByRole('table', { name: "Utilisateurs de l'instance" })

    await user.click(screen.getByRole('radio', { name: /Invités/ }))
    await user.type(screen.getByRole('searchbox', { name: 'Rechercher un utilisateur' }), 'noa')

    await waitFor(() => {
      const last = callsTo(fetchMock, 'GET /api/admin/users').at(-1)
      expect(last?.searchParams.get('status')).toBe('invited')
      expect(last?.searchParams.get('q')).toBe('noa')
    })
  })

  it("montre un état d'échec avec une reprise quand la liste ne se charge pas", async () => {
    mockApi({ ...baseRoutes(), 'GET /api/admin/users': () => ({ status: 500 }) })
    renderWithProviders(<AdminUsersPage />)

    expect(await screen.findByText('Impossible de charger les données')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })

  it('montre « accès refusé » sur un 403', async () => {
    mockApi({ ...baseRoutes(), 'GET /api/admin/users': () => ({ status: 403 }) })
    renderWithProviders(<AdminUsersPage />)

    expect(await screen.findByRole('heading', { name: 'Accès refusé' })).toBeInTheDocument()
  })

  it("ouvre le détail, décrit l'appareil en mots simples et révoque une session", async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi({
      ...baseRoutes(),
      [`DELETE /api/admin/users/${USER_ACTIVE.id}/sessions/session-ref-1`]: () => ({ status: 204 }),
    })
    renderWithProviders(<AdminUsersPage />)

    await user.click(await screen.findByText('Sam Durand'))
    const panel = await screen.findByRole('dialog', { name: "Détail de l'utilisateur" })
    expect(await within(panel).findByText('Firefox, Windows')).toBeInTheDocument()
    expect(within(panel).getByText('Safari, iPhone')).toBeInTheDocument()

    await user.click(
      within(panel).getByRole('button', { name: 'Révoquer la session de Firefox, Windows' }),
    )

    await waitFor(() => {
      expect(
        callsTo(fetchMock, `DELETE /api/admin/users/${USER_ACTIVE.id}/sessions/session-ref-1`),
      ).toHaveLength(1)
    })
  })

  it("refuse de se désactiver ou de se rétrograder, avec l'explication", async () => {
    const user = userEvent.setup()
    mockApi(baseRoutes())
    renderWithProviders(<AdminUsersPage />)

    await user.click(await screen.findByText('Ada Admin'))
    const panel = await screen.findByRole('dialog', { name: "Détail de l'utilisateur" })

    expect(
      await within(panel).findByRole('button', { name: 'Désactiver le compte' }),
    ).toBeDisabled()
    expect(
      within(panel).getByRole('button', { name: "Retirer le rôle d'administrateur" }),
    ).toBeDisabled()
    expect(
      within(panel).getByText('Vous ne pouvez pas désactiver votre propre compte.'),
    ).toBeInTheDocument()
  })

  it('confirme une désactivation en listant ses conséquences et montre le refus 409', async () => {
    const user = userEvent.setup()
    mockApi({
      ...baseRoutes(),
      [`POST /api/admin/users/${USER_ACTIVE.id}/deactivate`]: () => ({
        status: 409,
        body: { statusCode: 409, message: 'Action impossible dans cet etat.' },
      }),
    })
    renderWithProviders(<AdminUsersPage />)

    await user.click(await screen.findByText('Sam Durand'))
    const panel = await screen.findByRole('dialog', { name: "Détail de l'utilisateur" })
    await user.click(await within(panel).findByRole('button', { name: 'Désactiver le compte' }))

    const confirm = await screen.findByRole('alertdialog', {
      name: 'Désactiver le compte de Sam Durand ?',
    })
    expect(
      within(confirm).getByText('Ses 2 sessions actives sont révoquées immédiatement.'),
    ).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Désactiver' }))

    expect(await within(confirm).findByRole('alert')).toHaveTextContent('Action impossible')
  })

  it("crée une invitation, affiche le lien et signale l'e-mail non parti", async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi({
      ...baseRoutes(),
      'POST /api/admin/invitations': () => ({
        status: 201,
        body: {
          id: 'inv-1',
          userId: 'user-1',
          link: 'https://app.example.com/invitation/abc123',
          expiresAt: '2026-11-19T09:00:00.000Z',
          mailSent: false,
        },
      }),
    })
    renderWithProviders(<AdminUsersPage />)

    useAuthStore.getState().setUser(SELF_ME as never)
    await user.click(await screen.findByRole('button', { name: 'Inviter' }))
    const dialog = await screen.findByRole('dialog', { name: 'Inviter un utilisateur' })
    await user.type(
      within(dialog).getByLabelText('Adresse e-mail'),
      'nouvelle.personne@example.com',
    )
    await user.click(within(dialog).getByRole('checkbox', { name: /Administrateur/ }))
    await user.click(within(dialog).getByRole('button', { name: "Créer l'invitation" }))

    expect(
      await within(dialog).findByDisplayValue('https://app.example.com/invitation/abc123'),
    ).toBeInTheDocument()
    expect(within(dialog).getByText(/L'e-mail n'a pas pu être envoyé/)).toBeInTheDocument()
    const post = (fetchMock.mock.calls as [string, RequestInit][]).find(
      ([, init]: [string, RequestInit]) => init?.method === 'POST',
    )
    expect(JSON.parse((post?.[1] as RequestInit).body as string)).toEqual({
      email: 'nouvelle.personne@example.com',
      grantsAdmin: true,
    })
  })

  it("approuve une demande d'accès", async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi({
      ...baseRoutes(),
      [`POST /api/admin/access-requests/${PENDING_REQUEST.id}/approve`]: () => ({
        body: { ...PENDING_REQUEST, status: 'approved' },
      }),
    })
    renderWithProviders(<AdminUsersPage />)

    await user.click(await screen.findByRole('tab', { name: /Demandes d'accès/ }))
    await user.click(
      await screen.findByRole('button', { name: 'Approuver la demande de Lou Demande' }),
    )

    await waitFor(() => {
      expect(
        callsTo(fetchMock, `POST /api/admin/access-requests/${PENDING_REQUEST.id}/approve`),
      ).toHaveLength(1)
    })
  })

  it("n'a pas de liste de comptes pour la montrer quand rien n'est trouvé", async () => {
    mockApi({
      ...baseRoutes(),
      'GET /api/admin/users': () => ({
        body: { users: [], counts: { invited: 0, active: 0, deactivated: 0 } },
      }),
    })
    renderWithProviders(<AdminUsersPage />)

    expect(await screen.findByText('Aucun utilisateur')).toBeInTheDocument()
  })
})
