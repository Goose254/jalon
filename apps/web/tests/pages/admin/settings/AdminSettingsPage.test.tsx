import type { SettingsView } from '@jalon/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { AdminSettingsPage } from '@/pages/admin/settings/AdminSettingsPage'
import { callsTo, mockApi, restoreApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

afterEach(() => {
  restoreApi()
})

const unset = { source: 'unset' as const, locked: false }

const view = (overrides: Partial<SettingsView> = {}): SettingsView => ({
  general: {
    name: { value: 'Atelier', source: 'database', locked: false },
    timezone: { value: 'Europe/Paris', source: 'default', locked: false },
    dateFormat: { value: 'long', source: 'default', locked: false },
    language: { value: 'fr', source: 'default', locked: false },
  },
  mail: {
    configured: true,
    host: { value: 'smtp.example.com', source: 'database', locked: false },
    port: { value: 587, source: 'database', locked: false },
    security: { value: 'starttls', source: 'database', locked: false },
    user: { value: 'robot', source: 'database', locked: false },
    password: { set: true, setAt: '2026-11-19T10:00:00.000Z', source: 'database', locked: false },
    fromName: { value: null, ...unset },
    fromAddress: { value: 'jalon@example.com', source: 'database', locked: false },
  },
  sso: {
    configured: false,
    issuer: { value: null, ...unset },
    clientId: { value: null, ...unset },
    clientSecret: { set: false, setAt: null, ...unset },
    buttonLabel: { value: 'GitLab', source: 'default', locked: false },
    accessRequests: { value: true, source: 'default', locked: false },
    callbackUrl: 'http://localhost:5180/api/auth/oidc/callback',
  },
  environment: {
    appOrigin: 'http://localhost:5180',
    nodeEnv: 'development',
    items: [
      { name: 'SESSION_IDLE', value: '7200000', unit: 'ms' },
      { name: 'ATTACHMENT_MAX_BYTES', value: '26214400', unit: 'bytes' },
    ],
  },
  ...overrides,
})

describe('AdminSettingsPage', () => {
  it('montre les quatre sections, les valeurs lues et un secret jamais prérempli', async () => {
    mockApi({ 'GET /api/admin/settings': () => ({ body: view() }) })
    renderWithProviders(<AdminSettingsPage />)

    expect(await screen.findByLabelText("Nom de l'instance")).toHaveValue('Atelier')
    expect(screen.getByRole('heading', { name: "Paramètres de l'instance" })).toBeInTheDocument()
    for (const name of ['Général', 'Courriel', 'Connexion unique', 'Environnement']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    }
    expect(screen.getByLabelText("Nom de l'instance")).toHaveValue('Atelier')
    expect(screen.getByLabelText('Serveur')).toHaveValue('smtp.example.com')
    expect(screen.getByLabelText('Mot de passe')).toHaveValue('')
    expect(screen.getByText(/Enregistré le .*Laissez vide pour le garder/)).toBeInTheDocument()
    expect(screen.getByText('2 h')).toBeInTheDocument()
    expect(screen.getByText('25 Mio')).toBeInTheDocument()
  })

  it("verrouille ce que l'environnement impose et le dit", async () => {
    const locked = view()
    locked.mail = {
      ...locked.mail,
      host: { value: 'env.example.com', source: 'environment', locked: true },
      port: { value: 2525, source: 'environment', locked: true },
      user: { value: null, source: 'environment', locked: true },
      password: { set: true, setAt: null, source: 'environment', locked: true },
    }
    mockApi({ 'GET /api/admin/settings': () => ({ body: locked }) })
    renderWithProviders(<AdminSettingsPage />)

    expect(await screen.findAllByText('Défini par la configuration du serveur')).not.toHaveLength(0)
    expect(screen.getByLabelText('Serveur')).toBeDisabled()
    expect(screen.getByLabelText('Port')).toBeDisabled()
    expect(screen.getByText('Défini par la configuration du serveur.')).toBeInTheDocument()
  })

  it("enregistre le courrier sans renvoyer le mot de passe quand il n'est pas modifié", async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi({
      'GET /api/admin/settings': () => ({ body: view() }),
      'PUT /api/admin/settings/mail': () => ({ status: 204 }),
    })
    renderWithProviders(<AdminSettingsPage />)

    const port = await screen.findByLabelText('Port')
    await user.clear(port)
    await user.type(port, '2525')
    const mailCard = screen
      .getByRole('heading', { name: 'Courriel' })
      .closest('section') as HTMLElement
    await user.click(within(mailCard).getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(callsTo(fetchMock, 'PUT /api/admin/settings/mail')).toHaveLength(1))
    const call = (fetchMock.mock.calls as [string, RequestInit][]).find(([url]) =>
      url.endsWith('/settings/mail'),
    )
    const body = JSON.parse(String(call?.[1].body)) as Record<string, unknown>
    expect(body).toMatchObject({ host: 'smtp.example.com', port: 2525, user: 'robot' })
    expect(body).not.toHaveProperty('password')
  })

  it('demande de ressaisir le mot de passe quand le serveur refuse de le garder', async () => {
    const user = userEvent.setup()
    mockApi({
      'GET /api/admin/settings': () => ({ body: view() }),
      'PUT /api/admin/settings/mail': () => ({
        status: 400,
        body: { message: 'Secret requis.', reason: 'secret_required' },
      }),
    })
    renderWithProviders(<AdminSettingsPage />)

    const mailCard = (await screen.findByRole('heading', { name: 'Courriel' })).closest(
      'section',
    ) as HTMLElement
    await user.click(within(mailCard).getByRole('button', { name: 'Enregistrer' }))
    expect(
      await screen.findByText(/Saisissez de nouveau le mot de passe : le serveur/),
    ).toBeInTheDocument()
  })

  it("rend la classe du résultat d'un message d'essai en phrase, sans détail du serveur", async () => {
    const user = userEvent.setup()
    mockApi({
      'GET /api/admin/settings': () => ({ body: view() }),
      'POST /api/admin/settings/mail/test': () => ({ body: { result: 'address_refused' } }),
    })
    renderWithProviders(<AdminSettingsPage />)

    await user.click(await screen.findByRole('button', { name: "Envoyer un message d'essai" }))

    expect(
      await screen.findByText(/Ce serveur est refusé : il est sur un réseau interne/),
    ).toBeInTheDocument()
  })

  it("teste l'émetteur saisi et affiche un échec propre", async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi({
      'GET /api/admin/settings': () => ({ body: view() }),
      'POST /api/admin/settings/sso/test': () => ({ body: { result: 'unreachable' } }),
    })
    renderWithProviders(<AdminSettingsPage />)

    await user.type(
      await screen.findByLabelText("Adresse de l'émetteur"),
      'https://idp.example.com',
    )
    await user.click(screen.getByRole('button', { name: 'Tester la configuration' }))

    expect(await screen.findByText(/Le fournisseur est injoignable/)).toBeInTheDocument()
    const call = (fetchMock.mock.calls as [string, RequestInit][]).find(([url]) =>
      url.endsWith('/sso/test'),
    )
    expect(JSON.parse(String(call?.[1].body))).toEqual({ issuer: 'https://idp.example.com' })
  })

  it('exige le secret du client à la première écriture', async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi({ 'GET /api/admin/settings': () => ({ body: view() }) })
    renderWithProviders(<AdminSettingsPage />)

    await user.type(
      await screen.findByLabelText("Adresse de l'émetteur"),
      'https://idp.example.com',
    )
    await user.type(screen.getByLabelText('Identifiant du client'), 'client')
    const ssoCard = screen
      .getByRole('heading', { name: 'Connexion unique' })
      .closest('section') as HTMLElement
    await user.click(within(ssoCard).getByRole('button', { name: 'Enregistrer' }))

    expect(
      await screen.findByText(/Renseignez l'adresse, l'identifiant et le secret/),
    ).toBeInTheDocument()
    expect(callsTo(fetchMock, 'PUT /api/admin/settings/sso')).toHaveLength(0)
  })

  it("signale une adresse de navigateur qui n'est pas l'adresse publique", async () => {
    mockApi({ 'GET /api/admin/settings': () => ({ body: view() }) })
    renderWithProviders(<AdminSettingsPage />)

    expect(await screen.findAllByText(/l'adresse publique ne correspond pas/)).not.toHaveLength(0)
  })
})
