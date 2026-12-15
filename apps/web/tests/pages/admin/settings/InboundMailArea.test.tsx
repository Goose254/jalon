import type { InboundLogPage, InboundMailSettingsView } from '@jalon/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { applyLanguage } from '@/i18n'
import { InboundMailArea } from '@/pages/admin/settings/InboundMailArea'
import { callsTo, mockApi, restoreApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

afterEach(async () => {
  restoreApi()
  await applyLanguage('fr')
})

const saved = <T,>(value: T) => ({ value, source: 'database' as const, locked: false })

const view = (overrides: Partial<InboundMailSettingsView> = {}): InboundMailSettingsView => ({
  configured: true,
  enabled: saved(true),
  host: saved('imap.example.com'),
  port: saved(993),
  security: saved('tls'),
  user: saved('jalon'),
  password: { set: true, setAt: '2026-12-14T10:00:00.000Z', source: 'database', locked: false },
  folder: saved('INBOX'),
  address: saved('jalon@example.com'),
  authservId: saved('mx.example.com'),
  intervalMinutes: saved(5),
  afterProcessing: saved('move'),
  processedFolder: saved('Jalon'),
  lastPoll: { at: '2026-12-15T09:00:00.000Z', result: 'ok', processed: 2 },
  ...overrides,
})

const LOG: InboundLogPage = {
  entries: [
    {
      id: 'l1',
      at: '2026-12-15T09:00:00.000Z',
      sender: 'camille@example.com',
      senderDomain: null,
      kind: 'ticket',
      project: { id: 'p1', key: 'ALP', name: 'Portail' },
      issue: { key: 'ALP-12', number: 12 },
      outcome: 'accepted',
      reason: null,
    },
    {
      id: 'l2',
      at: '2026-12-15T08:00:00.000Z',
      sender: null,
      senderDomain: 'stranger.example.org',
      kind: null,
      project: null,
      issue: null,
      outcome: 'refused',
      reason: 'unknown_sender',
    },
  ],
  nextCursor: null,
}

const render = (routes: Parameters<typeof mockApi>[0] = {}): ReturnType<typeof mockApi> => {
  const fetchMock = mockApi({
    'GET /api/admin/inbound-mail': () => ({ body: view() }),
    'GET /api/admin/inbound-mail/log': () => ({ body: LOG }),
    ...routes,
  })
  renderWithProviders(<InboundMailArea />)

  return fetchMock
}

describe('InboundMailArea', () => {
  it('montre les réglages, un mot de passe jamais prérempli et la dernière relève', async () => {
    render()

    expect(await screen.findByLabelText('Serveur IMAP')).toHaveValue('imap.example.com')
    expect(screen.getByLabelText('Mot de passe')).toHaveValue('')
    expect(screen.getByLabelText("Serveur d'authentification de confiance")).toHaveValue(
      'mx.example.com',
    )
    expect(screen.getByText('Activé')).toBeInTheDocument()
    expect(screen.getByText(/2 messages traités/)).toBeInTheDocument()
  })

  it('enregistre sans renvoyer le mot de passe et refuse une adresse étiquetée', async () => {
    const user = userEvent.setup()
    const fetchMock = render({ 'PUT /api/admin/inbound-mail': () => ({ status: 204 }) })

    const address = await screen.findByLabelText('Adresse de la boîte')
    await user.clear(address)
    await user.type(address, 'jalon+x@example.com')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(screen.getByText(/Une adresse sans étiquette/)).toBeInTheDocument()
    expect(callsTo(fetchMock, 'PUT /api/admin/inbound-mail')).toHaveLength(0)

    await user.clear(address)
    await user.type(address, 'support@example.com')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(callsTo(fetchMock, 'PUT /api/admin/inbound-mail')).toHaveLength(1))
    const call = (fetchMock.mock.calls as [string, RequestInit][]).find(
      ([url, init]) => url.endsWith('/admin/inbound-mail') && init.method === 'PUT',
    )
    const body = JSON.parse(String(call?.[1].body)) as Record<string, unknown>
    expect(body).toMatchObject({ address: 'support@example.com', port: 993, security: 'tls' })
    expect(body).not.toHaveProperty('password')
  })

  it('demande le mot de passe dans son champ quand le serveur change', async () => {
    const user = userEvent.setup()
    render({
      'PUT /api/admin/inbound-mail': () => ({
        status: 400,
        body: { message: 'Secret requis.', reason: 'secret_required' },
      }),
    })

    const host = await screen.findByLabelText('Serveur IMAP')
    await user.clear(host)
    await user.type(host, 'imap.example.org')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText(/il est exigé au premier enregistrement/)).toBeInTheDocument()
    expect(screen.getByLabelText('Mot de passe')).toHaveAccessibleDescription(
      /Saisissez le mot de passe de la boîte\./,
    )
  })

  it('rappelle que le serveur doit retirer les en-têtes qui portent son identifiant', async () => {
    render()

    expect(
      await screen.findByText(/doit retirer, à l'arrivée, tout en-tête Authentication-Results/),
    ).toBeInTheDocument()
  })

  it.each([
    ['ok', 'Connexion réussie : le dossier est lisible.'],
    ['auth_failed', "Le serveur a refusé l'identifiant ou le mot de passe."],
    ['folder_missing', "Le dossier n'existe pas sur le serveur."],
  ])('rend le résultat %s de l’essai en phrase', async (result, sentence) => {
    const user = userEvent.setup()
    render({ 'POST /api/admin/inbound-mail/test': () => ({ body: { result } }) })

    await user.click(await screen.findByRole('button', { name: 'Tester la connexion' }))
    expect(await screen.findByText(sentence)).toBeInTheDocument()
  })

  it('liste les courriels reçus : adresse d’un compte, domaine seul d’un inconnu, motif', async () => {
    render()

    const table = await screen.findByRole('table', { name: 'Courriels reçus' })
    const accepted = within(table).getByRole('row', { name: /camille@example.com/ })
    expect(accepted).toHaveTextContent('Accepté')
    const refused = within(table).getByRole('row', { name: /stranger.example.org/ })
    expect(refused).toHaveTextContent("Quelqu'un de stranger.example.org")
    expect(refused).toHaveTextContent('Aucun compte à cette adresse')
  })

  it('parle anglais', async () => {
    await applyLanguage('en')
    render()

    expect(await screen.findByRole('heading', { name: 'Incoming email' })).toBeInTheDocument()
    expect(await screen.findByRole('table', { name: 'Received email' })).toHaveTextContent(
      'No account with this address',
    )
  })
})
