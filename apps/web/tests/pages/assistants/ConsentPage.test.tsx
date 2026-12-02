import { Route, Routes } from 'react-router'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ConsentPage } from '@/pages/assistants/ConsentPage'
import { useAuthStore } from '@/store/useAuthStore'
import { takeConsentReturn } from '@/utils/consentReturn.utils'
import { CONSENT_REQUEST, REQUEST_ID } from '@tests/utils/assistantsFixtures'
import { FAKE_ME, mockAuthApi } from '@tests/utils/authApi'
import type { FakeRoute } from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const REQUEST_PATH: string = `/api/assistants/requests/${REQUEST_ID}`
const DECISION_PATH: string = `${REQUEST_PATH}/decision`
const BACK: string = 'http://127.0.0.1:8765/callback?code=x&state=s&iss=http%3A%2F%2Flocalhost'

const renderAt = (route: string): void => {
  renderWithProviders(
    <Routes>
      <Route
        path="/assistant/autoriser"
        element={<ConsentPage />}
      />
      <Route
        path="/connexion"
        element={<p>Écran de connexion</p>}
      />
    </Routes>,
    route,
  )
}

const signedIn = (extra: Record<string, FakeRoute> = {}): ReturnType<typeof mockAuthApi> =>
  mockAuthApi({
    'GET /api/auth/me': { body: FAKE_ME },
    [`GET ${REQUEST_PATH}`]: { body: CONSENT_REQUEST },
    [`POST ${DECISION_PATH}`]: { body: { redirect: BACK } },
    ...extra,
  })

const assign = vi.fn()

beforeEach(() => {
  vi.stubGlobal('location', { ...window.location, assign })
  assign.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
  useAuthStore.getState().clear()
  window.sessionStorage.clear()
})

describe("écran de consentement d'un assistant", () => {
  it.each([
    ['demande', "Cette demande de connexion n'est pas valable"],
    ['client', "La demande n'a pas pu être traitée"],
    ['autre', "La demande n'a pas pu être traitée"],
  ])("montre la page d'erreur %s sans rien demander au serveur", async (reason, text) => {
    const { fetchMock } = mockAuthApi({})
    renderAt(`/assistant/autoriser?erreur=${reason}`)

    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining('/assistants/'),
      expect.anything(),
    )
  })

  it('traite une adresse sans identifiant valable comme une demande expirée', async () => {
    mockAuthApi({})
    renderAt('/assistant/autoriser?demande=court')

    expect(await screen.findByRole('alert')).toHaveTextContent("Cette demande n'existe plus")
  })

  it('sans session, retient la demande et envoie à la connexion', async () => {
    mockAuthApi({
      'GET /api/auth/me': { status: 401, body: {} },
      [`GET ${REQUEST_PATH}`]: { status: 401, body: {} },
    })
    renderAt(`/assistant/autoriser?demande=${REQUEST_ID}`)

    expect(await screen.findByText('Écran de connexion')).toBeInTheDocument()
    expect(takeConsentReturn()).toBe(`/assistant/autoriser?demande=${REQUEST_ID}`)
  })

  it('une demande introuvable est expirée', async () => {
    signedIn({ [`GET ${REQUEST_PATH}`]: { status: 404, body: {} } })
    renderAt(`/assistant/autoriser?demande=${REQUEST_ID}`)

    expect(await screen.findByRole('alert')).toHaveTextContent('a expiré')
  })

  it("dit quand l'administrateur n'a pas activé les connexions personnelles", async () => {
    signedIn({
      [`GET ${REQUEST_PATH}`]: {
        status: 404,
        body: { statusCode: 404, message: 'Introuvable.', reason: 'personal_disabled' },
      },
    })
    renderAt(`/assistant/autoriser?demande=${REQUEST_ID}`)

    expect(await screen.findByRole('alert')).toHaveTextContent("L'administrateur de cette instance")
    expect(screen.queryByRole('button', { name: 'Autoriser' })).not.toBeInTheDocument()
  })

  it("montre qui est connecté, l'application comme un texte déclaré et non vérifié, et l'adresse de retour", async () => {
    signedIn()
    renderAt(`/assistant/autoriser?demande=${REQUEST_ID}`)

    expect(await screen.findByText('<b>Assistant</b> de test')).toBeInTheDocument()
    expect(screen.getByText('Camille Laurent (camille.laurent@example.com)')).toBeInTheDocument()
    expect(screen.getByText("Nom déclaré par l'application, non vérifié")).toBeInTheDocument()
    expect(screen.getByText('127.0.0.1:8765')).toBeInTheDocument()
    expect(screen.getByText('Inscrite sur Jalon')).toBeInTheDocument()
    expect(screen.getByText('il y a 2 min')).toBeInTheDocument()
    expect(screen.getByText(/reste sur votre ordinateur/)).toBeInTheDocument()
    expect(screen.getByText(/jamais au-delà de vos propres droits/)).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Lecture seule/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /Tous mes projets et espaces/ })).toBeChecked()
  })

  it("approuve en lecture seule par défaut et part vers l'application", async () => {
    const user = userEvent.setup()
    const { sent } = signedIn()
    renderAt(`/assistant/autoriser?demande=${REQUEST_ID}`)

    await user.click(await screen.findByRole('button', { name: 'Autoriser' }))

    await waitFor(() => expect(assign).toHaveBeenCalledWith(BACK))
    expect(sent[`POST ${DECISION_PATH}`]).toEqual([{ approve: true, access: 'read' }])
    expect(screen.getByText("Retour vers l'application...")).toBeInTheDocument()
  })

  it("envoie l'écriture et la sélection choisies, et refuse une sélection vide", async () => {
    const user = userEvent.setup()
    const { sent } = signedIn()
    renderAt(`/assistant/autoriser?demande=${REQUEST_ID}`)

    await user.click(await screen.findByRole('radio', { name: /Lecture et écriture/ }))
    await user.click(screen.getByRole('radio', { name: /Une sélection/ }))
    await user.click(screen.getByRole('button', { name: 'Autoriser' }))
    expect(screen.getByText(/Cochez au moins un projet/)).toBeInTheDocument()
    expect(sent[`POST ${DECISION_PATH}`]).toBeUndefined()

    await user.click(screen.getByRole('checkbox', { name: 'ALPHA - Projet Alpha' }))
    await user.click(screen.getByRole('checkbox', { name: 'DOC - Documentation' }))
    await user.click(screen.getByRole('button', { name: 'Autoriser' }))

    await waitFor(() => expect(assign).toHaveBeenCalled())
    expect(sent[`POST ${DECISION_PATH}`]).toEqual([
      {
        approve: true,
        access: 'write',
        projects: ['00000000-0000-7000-8000-000000000001'],
        spaces: ['00000000-0000-7000-8000-000000000003'],
      },
    ])
  })

  it("n'offre pas l'écriture à un client qui ne l'a pas demandée", async () => {
    signedIn({ [`GET ${REQUEST_PATH}`]: { body: { ...CONSENT_REQUEST, offersWrite: false } } })
    renderAt(`/assistant/autoriser?demande=${REQUEST_ID}`)

    expect(await screen.findByRole('radio', { name: /Lecture seule/ })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /Lecture et écriture/ })).not.toBeInTheDocument()
  })

  it("refuse, et rend le refus à l'application", async () => {
    const user = userEvent.setup()
    const { sent } = signedIn()
    renderAt(`/assistant/autoriser?demande=${REQUEST_ID}`)

    await user.click(await screen.findByRole('button', { name: 'Refuser' }))

    await waitFor(() => expect(assign).toHaveBeenCalledWith(BACK))
    expect(sent[`POST ${DECISION_PATH}`]).toEqual([{ approve: false }])
  })

  it("dit quand le nombre maximal d'assistants est atteint", async () => {
    const user = userEvent.setup()
    signedIn({
      [`POST ${DECISION_PATH}`]: {
        status: 409,
        body: { statusCode: 409, reason: 'connection_limit', message: 'x' },
      },
    })
    renderAt(`/assistant/autoriser?demande=${REQUEST_ID}`)
    await user.click(await screen.findByRole('button', { name: 'Autoriser' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('nombre maximal')
    expect(assign).not.toHaveBeenCalled()
  })

  it("garde l'écran sur une panne, avec un message", async () => {
    const user = userEvent.setup()
    signedIn({ [`POST ${DECISION_PATH}`]: { status: 500, body: {} } })
    renderAt(`/assistant/autoriser?demande=${REQUEST_ID}`)
    await user.click(await screen.findByRole('button', { name: 'Autoriser' }))

    expect(await screen.findByText(/n'a pas pu être traitée/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Autoriser' })).toBeEnabled()
  })

  it("« ce n'est pas vous ? » ferme la session et retient la demande", async () => {
    const user = userEvent.setup()
    signedIn({ 'POST /api/auth/logout': { status: 204 } })
    renderAt(`/assistant/autoriser?demande=${REQUEST_ID}`)

    await user.click(await screen.findByRole('button', { name: "Ce n'est pas vous ?" }))

    expect(await screen.findByText('Écran de connexion')).toBeInTheDocument()
    expect(takeConsentReturn()).toBe(`/assistant/autoriser?demande=${REQUEST_ID}`)
  })
})
