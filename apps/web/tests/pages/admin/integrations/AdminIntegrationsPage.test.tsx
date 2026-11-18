import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { AdminIntegrationsPage } from '@/pages/admin/integrations/AdminIntegrationsPage'
import { CONNECTION } from '@tests/utils/gitlabFixtures'
import { callsTo, mockApi, restoreApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const BASE = '/api/admin/integrations/gitlab/connections'
const DESTINATIONS = '/api/admin/integrations/webhook-destinations'
const NO_DESTINATIONS: Record<string, MockHandler> = {
  [`GET ${DESTINATIONS}`]: () => ({ body: { destinations: [] } }),
}
const SOON = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString()
const PAST = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

const routes = (connections = [CONNECTION]): Record<string, MockHandler> => ({
  ...NO_DESTINATIONS,
  [`GET ${BASE}`]: () => ({ body: { connections } }),
})

afterEach(restoreApi)

describe('AdminIntegrationsPage', () => {
  it('montre le jeton masqué avec ses quatre derniers caractères, jamais le jeton', async () => {
    mockApi(routes())
    renderWithProviders(<AdminIntegrationsPage />)

    const table = await screen.findByRole('table', { name: 'Connexions GitLab' })
    const row = within(table).getByRole('row', { name: /GitLab de l'équipe/ })
    expect(within(row).getByText('x4Kq')).toBeInTheDocument()
    expect(within(row).getByText('Jeton se terminant par')).toBeInTheDocument()
    expect(within(row).getByText('https://gitlab.example.com')).toBeInTheDocument()
    // Les colonnes du compte robot et des projets se retirent sous une largeur de cadre que jsdom ne mesure pas.
  })

  it("avertit trente jours avant l'expiration, et une fois le jeton expiré", async () => {
    mockApi(
      routes([
        { ...CONNECTION, id: 'k1', name: 'Bientôt', tokenExpiresAt: SOON },
        { ...CONNECTION, id: 'k2', name: 'Périmée', tokenExpiresAt: PAST },
        { ...CONNECTION, id: 'k3', name: 'Lointaine' },
        { ...CONNECTION, id: 'k4', name: 'Sans date', tokenExpiresAt: null },
      ]),
    )
    renderWithProviders(<AdminIntegrationsPage />)

    const table = await screen.findByRole('table', { name: 'Connexions GitLab' })
    expect(
      within(within(table).getByRole('row', { name: /Bientôt/ })).getByText(/Expire dans 10 jours/),
    ).toBeInTheDocument()
    expect(
      within(within(table).getByRole('row', { name: /Périmée/ })).getByText('Expiré'),
    ).toBeInTheDocument()
    const far = within(table).getByRole('row', { name: /Lointaine/ })
    expect(within(far).queryByText('Expiré')).toBeNull()
    expect(within(far).queryByText(/Expire dans/)).toBeNull()
    expect(
      within(within(table).getByRole('row', { name: /Sans date/ })).getByText(
        'Sans expiration connue',
      ),
    ).toBeInTheDocument()
  })

  it('annonce le chargement, puis un état vide sans connexion', async () => {
    mockApi(routes([]))
    renderWithProviders(<AdminIntegrationsPage />)

    expect(screen.getAllByRole('status')[0]).toHaveTextContent('Chargement en cours')
    expect(await screen.findByText('Aucune connexion GitLab')).toBeInTheDocument()
  })

  it('annonce un accès retiré et propose de réessayer sur un autre échec', async () => {
    mockApi({ ...NO_DESTINATIONS, [`GET ${BASE}`]: () => ({ status: 403, body: {} }) })
    const { unmount } = renderWithProviders(<AdminIntegrationsPage />)
    expect(await screen.findByText('Accès refusé')).toBeInTheDocument()
    unmount()

    mockApi({ ...NO_DESTINATIONS, [`GET ${BASE}`]: () => ({ status: 500, body: {} }) })
    renderWithProviders(<AdminIntegrationsPage />)
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })

  it("vide le champ du jeton dès l'envoi et n'envoie pas de jeton en modification sans saisie", async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi({
      ...routes(),
      [`PATCH ${BASE}/k1`]: () => ({ body: { ...CONNECTION, name: 'Renommée' } }),
      [`POST ${BASE}`]: () => ({ status: 400, body: { reason: 'token_scope_missing' } }),
    })
    renderWithProviders(<AdminIntegrationsPage />)

    await user.click(
      await screen.findByRole('button', { name: "Modifier la connexion GitLab de l'équipe" }),
    )
    let dialog = screen.getByRole('dialog', { name: 'Modifier la connexion' })
    expect(within(dialog).getByLabelText("Jeton d'accès")).toHaveValue('')
    await user.clear(within(dialog).getByLabelText('Nom de la connexion'))
    await user.type(within(dialog).getByLabelText('Nom de la connexion'), 'Renommée')
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(callsTo(fetchMock, `PATCH ${BASE}/k1`)).toHaveLength(1))
    const patch = (fetchMock.mock.calls as [string, RequestInit][]).find(
      ([, init]) => init?.method === 'PATCH',
    )
    expect(JSON.parse(patch![1].body as string)).toEqual({ name: 'Renommée' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await user.click(screen.getByRole('button', { name: 'Ajouter une connexion' }))
    dialog = screen.getByRole('dialog', { name: 'Ajouter une connexion GitLab' })
    await user.type(within(dialog).getByLabelText('Nom de la connexion'), 'Essai')
    await user.type(
      within(dialog).getByLabelText('Adresse de GitLab'),
      'https://gitlab.example.com',
    )
    await user.type(within(dialog).getByLabelText("Jeton d'accès"), 'glpat-secret-token-0042')
    await user.click(within(dialog).getByRole('button', { name: /^Ajouter$/ }))

    expect(await within(dialog).findByText(/n'a pas la portée api/)).toBeInTheDocument()
    expect(within(dialog).getByLabelText("Jeton d'accès")).toHaveValue('')
    expect(document.body.innerHTML).not.toContain('glpat-secret-token')
  })

  it("explique qu'une connexion utilisée ne se supprime pas", async () => {
    const user = userEvent.setup()
    mockApi({
      ...routes(),
      [`DELETE ${BASE}/k1`]: () => ({ status: 409, body: { reason: 'connection_in_use' } }),
    })
    renderWithProviders(<AdminIntegrationsPage />)

    await user.click(
      await screen.findByRole('button', { name: "Supprimer la connexion GitLab de l'équipe" }),
    )
    const dialog = screen.getByRole('alertdialog')
    expect(within(dialog).getByText(/1 projet est encore lié/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Supprimer' }))

    expect(
      await within(dialog).findByText(/Des projets sont encore liés à cette connexion/),
    ).toBeInTheDocument()
  })
})
