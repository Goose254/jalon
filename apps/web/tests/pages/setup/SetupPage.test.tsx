import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { SetupPage } from '@/pages/setup/SetupPage'
import { callsTo, mockApi, restoreApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const TOKEN = 'S'.repeat(43)

const stateBody = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  checks: [
    { id: 'https', status: 'warning' },
    { id: 'encryptionKey', status: 'ok' },
    { id: 'mail', status: 'warning' },
    { id: 'migrations', status: 'ok' },
    { id: 'attachments', status: 'ok' },
  ],
  serverTime: new Date().toISOString(),
  appOrigin: window.location.origin,
  instance: { name: 'Jalon', timezone: 'Europe/Paris', dateFormat: 'long', saved: false },
  mail: { configured: false, fromEnvironment: false },
  administratorPending: false,
  ...overrides,
})

const notInstalled = {
  'GET /api/instance': () => ({ body: { configured: false } }),
}

beforeEach(() => {
  window.sessionStorage.clear()
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  restoreApi()
  window.sessionStorage.clear()
})

describe('SetupPage', () => {
  it('demande le lien quand il manque, sans rien appeler', async () => {
    const fetchMock = mockApi(notInstalled)
    renderWithProviders(<SetupPage />, '/installation')

    expect(
      await screen.findByRole('heading', { name: "Lien d'installation requis" }),
    ).toBeInTheDocument()
    expect(screen.getByText('jalon setup-link')).toBeInTheDocument()
    expect(callsTo(fetchMock, 'GET /api/setup/state')).toHaveLength(0)
  })

  it("lit le jeton du fragment, l'envoie en en-tête et montre les vérifications", async () => {
    window.history.replaceState(null, '', `/installation#${TOKEN}`)
    const fetchMock = mockApi({
      ...notInstalled,
      'GET /api/setup/state': () => ({ body: stateBody() }),
    })
    renderWithProviders(<SetupPage />, '/installation')

    expect(await screen.findByText('Adresse du site')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Bienvenue' })).toBeInTheDocument()
    expect(screen.getByText('Heure du serveur')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Commencer' })).toBeEnabled()
    const headers = (fetchMock.mock.calls as [string, RequestInit][]).find(([url]) =>
      url.endsWith('/setup/state'),
    )?.[1].headers as Record<string, string>
    expect(headers['x-jalon-setup']).toBe(TOKEN)
    expect(window.location.hash).toBe('')
  })

  it("bloque le départ quand l'adresse du navigateur n'est pas celle du serveur", async () => {
    window.history.replaceState(null, '', `/installation#${TOKEN}`)
    mockApi({
      ...notInstalled,
      'GET /api/setup/state': () => ({
        body: stateBody({ appOrigin: 'https://autre.example.com' }),
      }),
    })
    renderWithProviders(<SetupPage />, '/installation')

    expect(
      await screen.findByText(/le serveur attend https:\/\/autre.example.com/),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Commencer' })).toBeDisabled()
  })

  it('traite un 404 comme un lien invalide et ne dit rien de plus', async () => {
    window.history.replaceState(null, '', `/installation#${TOKEN}`)
    mockApi({ ...notInstalled, 'GET /api/setup/state': () => ({ status: 404 }) })
    renderWithProviders(<SetupPage />, '/installation')

    expect(
      await screen.findByRole('heading', { name: "Lien d'installation invalide ou expiré" }),
    ).toBeInTheDocument()
  })

  it("enregistre l'identité puis passe au courrier", async () => {
    window.history.replaceState(null, '', `/installation#${TOKEN}`)
    const user = userEvent.setup()
    let saved = false
    const fetchMock = mockApi({
      ...notInstalled,
      'GET /api/setup/state': () => ({
        body: stateBody({
          instance: { name: 'Jalon', timezone: 'Europe/Paris', dateFormat: 'long', saved },
        }),
      }),
      'PUT /api/setup/instance': () => {
        saved = true

        return { status: 204 }
      },
    })
    renderWithProviders(<SetupPage />, '/installation')

    await user.click(await screen.findByRole('button', { name: 'Commencer' }))
    const name = await screen.findByLabelText("Nom de l'instance")
    await user.clear(name)
    await user.type(name, 'Atelier')
    await user.click(screen.getByRole('button', { name: 'Enregistrer et continuer' }))

    expect(await screen.findByRole('heading', { name: 'Courrier sortant' })).toBeInTheDocument()
    expect(callsTo(fetchMock, 'PUT /api/setup/instance')).toHaveLength(1)
    await waitFor(() => expect(window.sessionStorage.getItem('jalon.setup.step')).toBe('mail'))
  })

  it("reprend à l'étape gardée en session après un rechargement", async () => {
    window.history.replaceState(null, '', `/installation#${TOKEN}`)
    window.sessionStorage.setItem('jalon.setup.step', 'mail')
    mockApi({
      ...notInstalled,
      'GET /api/setup/state': () => ({
        body: stateBody({
          instance: { name: 'Atelier', timezone: 'Europe/Paris', dateFormat: 'long', saved: true },
        }),
      }),
    })
    renderWithProviders(<SetupPage />, '/installation')

    expect(await screen.findByRole('heading', { name: 'Courrier sortant' })).toBeInTheDocument()
  })

  it('ne saute pas à une étape que le serveur ne permet pas encore', async () => {
    window.history.replaceState(null, '', `/installation#${TOKEN}`)
    window.sessionStorage.setItem('jalon.setup.step', 'security')
    mockApi({ ...notInstalled, 'GET /api/setup/state': () => ({ body: stateBody() }) })
    renderWithProviders(<SetupPage />, '/installation')

    expect(await screen.findByRole('heading', { name: 'Votre instance' })).toBeInTheDocument()
  })
})
