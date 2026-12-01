import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { AdminUsersPage } from '@/pages/admin/AdminUsersPage'
import { useAuthStore } from '@/store/useAuthStore'
import {
  ALL_USERS,
  BLOCKED_REQUEST,
  COUNTS,
  LINKABLE_REQUEST,
  PENDING_REQUEST,
  SELF_ME,
} from '@tests/utils/adminFixtures'
import { callsTo, mockApi, restoreApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const APPROVE: string = `POST /api/admin/access-requests/${LINKABLE_REQUEST.id}/approve`

const routes = (extra: Record<string, MockHandler> = {}): Record<string, MockHandler> => ({
  'GET /api/auth/me': () => ({ body: SELF_ME }),
  'GET /api/auth/methods': () => ({
    body: { password: true, gitlab: true, ssoLabel: 'Notre GitLab' },
  }),
  'GET /api/admin/users': () => ({ body: { users: ALL_USERS, counts: COUNTS } }),
  'GET /api/admin/access-requests': () => ({
    body: { requests: [PENDING_REQUEST, LINKABLE_REQUEST, BLOCKED_REQUEST] },
  }),
  ...extra,
})

const openRequests = async (): Promise<ReturnType<typeof userEvent.setup>> => {
  const user = userEvent.setup()
  renderWithProviders(<AdminUsersPage />)
  await user.click(await screen.findByRole('tab', { name: /Demandes d'accès/ }))

  return user
}

afterEach(() => {
  restoreApi()
  useAuthStore.getState().clear()
})

describe("demandes d'accès dont l'adresse a déjà un compte", () => {
  it("dit à quel compte l'adresse correspond, et rien pour une adresse libre", async () => {
    mockApi(routes())
    await openRequests()

    expect(
      await screen.findByText('Cette adresse correspond au compte de Sam Durand'),
    ).toBeInTheDocument()
    expect(screen.getAllByText(/Cette adresse correspond au compte de/)).toHaveLength(2)
  })

  it("demande une confirmation qui dit ce que fait l'approbation, puis approuve", async () => {
    const fetchMock = mockApi(
      routes({ [APPROVE]: () => ({ body: { ...LINKABLE_REQUEST, status: 'approved' } }) }),
    )
    const user = await openRequests()

    await user.click(await screen.findByRole('button', { name: 'Approuver la demande de Sam D.' }))

    const dialog = await screen.findByRole('dialog', {
      name: 'Associer Notre GitLab à un compte existant ?',
    })
    expect(
      within(dialog).getByText('Cette personne pourra se connecter à ce compte avec Notre GitLab.'),
    ).toBeInTheDocument()
    expect(callsTo(fetchMock, APPROVE)).toHaveLength(0)

    await user.click(within(dialog).getByRole('button', { name: 'Approuver et associer' }))

    await waitFor(() => expect(callsTo(fetchMock, APPROVE)).toHaveLength(1))
  })

  it("annuler la confirmation n'envoie rien", async () => {
    const fetchMock = mockApi(routes())
    const user = await openRequests()

    await user.click(await screen.findByRole('button', { name: 'Approuver la demande de Sam D.' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Annuler' }))

    expect(callsTo(fetchMock, APPROVE)).toHaveLength(0)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it("une demande dont le compte ne peut pas recevoir l'association n'est pas approuvable", async () => {
    mockApi(routes())
    await openRequests()

    expect(
      await screen.findByRole('button', { name: 'Approuver la demande de Noa F.' }),
    ).toBeDisabled()
    expect(screen.getByText(/il est désactivé ou déjà associé/)).toBeInTheDocument()
  })

  it("annonce le refus de droits quand le compte est administrateur et l'approbateur n'a pas toutes les clés", async () => {
    mockApi(routes({ [APPROVE]: () => ({ status: 403, body: { statusCode: 403 } }) }))
    const user = await openRequests()

    await user.click(await screen.findByRole('button', { name: 'Approuver la demande de Sam D.' }))
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Approuver et associer',
      }),
    )

    expect(
      await screen.findByText(/exige de détenir toutes les clés d'instance/),
    ).toBeInTheDocument()
  })

  it('une demande sans compte se décide sans confirmation', async () => {
    const fetchMock = mockApi(
      routes({
        [`POST /api/admin/access-requests/${PENDING_REQUEST.id}/approve`]: () => ({
          body: { ...PENDING_REQUEST, status: 'approved' },
        }),
      }),
    )
    const user = await openRequests()

    await user.click(
      await screen.findByRole('button', { name: 'Approuver la demande de Lou Demande' }),
    )

    await waitFor(() =>
      expect(
        callsTo(fetchMock, `POST /api/admin/access-requests/${PENDING_REQUEST.id}/approve`),
      ).toHaveLength(1),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
