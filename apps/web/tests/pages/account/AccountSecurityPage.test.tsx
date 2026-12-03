import { Route, Routes } from 'react-router'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AccountSecurityPage } from '@/pages/account/AccountSecurityPage'
import { isPasskeySupported } from '@/services/auth/webauthn.service'
import { useAuthStore } from '@/store/useAuthStore'
import { GITLAB_SUMMARY, LOCAL_READS, LOCAL_SUMMARY } from '@tests/utils/accountApi'
import { mockAuthApi } from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

vi.mock('@/services/auth/webauthn.service', () => ({
  isPasskeySupported: vi.fn((): boolean => true),
  promptRegistration: vi.fn(),
}))

const renderPage = (): void => {
  renderWithProviders(
    <Routes>
      <Route
        path="/compte/securite"
        element={<AccountSecurityPage />}
      />
      <Route
        path="/connexion"
        element={<p>Écran de connexion</p>}
      />
    </Routes>,
    '/compte/securite',
  )
}

beforeEach(() => {
  vi.mocked(isPasskeySupported).mockReturnValue(true)
})

afterEach(() => {
  vi.unstubAllGlobals()
  useAuthStore.getState().clear()
})

describe('page de sécurité du compte', () => {
  it('montre une carte par sujet pour un compte à mot de passe', async () => {
    mockAuthApi(LOCAL_READS)
    renderPage()

    for (const name of [
      'Mot de passe',
      "Application d'authentification",
      "Clés d'accès",
      'Codes de récupération',
      'Sessions actives',
    ]) {
      expect(await screen.findByRole('heading', { name, level: 2 })).toBeInTheDocument()
    }
    expect(
      await screen.findByText("7 codes sur 10 restants. Chaque code ne sert qu'une fois."),
    ).toBeInTheDocument()
    expect(screen.getByText('Ordinateur portable')).toBeInTheDocument()
    expect(screen.getByText('Configurée')).toBeInTheDocument()
  })

  it('montre les mêmes cartes pour une session ouverte par GitLab, sans carte réduite', async () => {
    mockAuthApi({ ...LOCAL_READS, 'GET /api/account/security': GITLAB_SUMMARY })
    renderPage()

    for (const name of [
      'Connexion',
      'Mot de passe',
      "Application d'authentification",
      "Clés d'accès",
      'Codes de récupération',
      'Sessions actives',
    ]) {
      expect(await screen.findByRole('heading', { name, level: 2 })).toBeVisible()
    }
    expect(screen.queryByRole('heading', { name: 'Compte protégé par GitLab' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Définir un mot de passe' })).toBeEnabled()
  })

  it("garde les sessions utilisables quand l'état de sécurité échoue", async () => {
    mockAuthApi({ ...LOCAL_READS, 'GET /api/account/security': { status: 500 } })
    renderPage()

    expect(await screen.findByText('Impossible de charger cette section.')).toBeInTheDocument()
    expect(await screen.findByText('Firefox, Windows')).toBeInTheDocument()
  })

  it("garde le reste quand la liste des clés d'accès échoue", async () => {
    mockAuthApi({ ...LOCAL_READS, 'GET /api/account/passkeys': { status: 500 } })
    renderPage()

    expect(await screen.findByText('Impossible de charger cette section.')).toBeInTheDocument()
    expect(await screen.findByText('Firefox, Windows')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Modifier le mot de passe' })).toBeEnabled()
  })

  it("masque l'ajout de clé quand le navigateur n'a pas WebAuthn", async () => {
    vi.mocked(isPasskeySupported).mockReturnValue(false)
    mockAuthApi(LOCAL_READS)
    renderPage()

    await screen.findByText('Ordinateur portable')

    expect(screen.queryByRole('button', { name: "Ajouter une clé d'accès" })).toBeNull()
  })

  it("retire l'application et les clés tant qu'elles sont le dernier second facteur", async () => {
    mockAuthApi({
      ...LOCAL_READS,
      'GET /api/account/security': {
        body: { ...(LOCAL_SUMMARY as { body: object }).body, passkeyCount: 0 },
      },
    })
    renderPage()

    const remove = await screen.findByRole('button', { name: 'Retirer' })

    expect(remove).toBeDisabled()
    expect(screen.getByText(/seule seconde vérification/)).toBeInTheDocument()
  })

  it("garde la dernière clé d'accès quand aucune application n'est configurée", async () => {
    mockAuthApi({
      ...LOCAL_READS,
      'GET /api/account/security': {
        body: { ...(LOCAL_SUMMARY as { body: object }).body, totpEnrolled: false, passkeyCount: 1 },
      },
      'GET /api/account/passkeys': {
        body: [
          {
            id: 'k1',
            name: 'Ordinateur portable',
            transports: [],
            createdAt: '2026-05-12T09:00:00.000Z',
            lastUsedAt: null,
          },
        ],
      },
    })
    renderPage()

    const remove = await screen.findByRole('button', {
      name: "Supprimer la clé d'accès Ordinateur portable",
    })

    expect(remove).toBeDisabled()
    expect(screen.getByText(/seule seconde vérification/)).toBeInTheDocument()
  })

  it('décrit les appareils en mots simples avec la session actuelle', async () => {
    mockAuthApi(LOCAL_READS)
    renderPage()

    const table = await screen.findByRole('table', { name: 'Sessions ouvertes sur votre compte' })

    expect(within(table).getByText('Firefox, Windows')).toBeInTheDocument()
    expect(within(table).getByText('Safari, iPhone')).toBeInTheDocument()
    expect(within(table).getByText('Session actuelle')).toBeInTheDocument()
    expect(within(table).getByText('203.0.113.24')).toBeInTheDocument()
  })

  it('révoque une session puis recharge la liste', async () => {
    let revoked: boolean = false
    const { fetchMock } = mockAuthApi({
      ...LOCAL_READS,
      'DELETE /api/account/sessions/r2': (): { status: number } => {
        revoked = true

        return { status: 204 }
      },
    })
    renderPage()

    await userEvent.click(
      await screen.findByRole('button', { name: 'Révoquer la session Safari, iPhone' }),
    )

    await waitFor(() => expect(revoked).toBe(true))
    const sessionReads = (): number =>
      fetchMock.mock.calls.filter((call: unknown[]): boolean => call[0] === '/api/account/sessions')
        .length
    await waitFor(() => expect(sessionReads()).toBe(2))
  })

  it('demande confirmation, dit que les assistants partent aussi, et annonce ce qui a été fermé', async () => {
    const { fetchMock } = mockAuthApi({
      ...LOCAL_READS,
      'POST /api/account/sessions/revoke-others': { body: { revoked: 2, revokedAssistants: 1 } },
    })
    const revokeCalls = (): number =>
      fetchMock.mock.calls.filter(
        (call: unknown[]): boolean => call[0] === '/api/account/sessions/revoke-others',
      ).length
    renderPage()

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Déconnecter les autres sessions et les assistants',
      }),
    )
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Déconnecter les autres sessions et les assistants ?',
    })
    expect(
      within(dialog).getByText(/tous les assistants connectés à votre compte perdront l'accès/),
    ).toBeInTheDocument()
    expect(revokeCalls()).toBe(0)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tout déconnecter' }))

    expect(
      await screen.findByText('2 autres sessions ont été fermées. 1 assistant a été déconnecté.'),
    ).toBeInTheDocument()
    expect(revokeCalls()).toBe(1)
  })

  it('renvoie à la connexion quand la session actuelle est fermée', async () => {
    const { sent } = mockAuthApi({
      ...LOCAL_READS,
      'DELETE /api/account/sessions/r1': { status: 204 },
    })
    renderPage()

    await userEvent.click(
      await screen.findByRole('button', { name: 'Révoquer la session Firefox, Windows' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Fermer cette session ?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Se déconnecter' }))

    expect(await screen.findByText('Écran de connexion')).toBeInTheDocument()
    expect(sent).toEqual({})
  })
})
