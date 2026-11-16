import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/router/AppRoutes'
import { isPasskeySupported, promptAuthentication } from '@/services/auth/webauthn.service'
import { useAuthStore } from '@/store/useAuthStore'
import { FAKE_ME, mockAuthApi, sessionRoute, type FakeRoute } from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

vi.mock('@/services/auth/webauthn.service', () => ({
  isPasskeySupported: vi.fn((): boolean => false),
  promptAuthentication: vi.fn(),
}))

const METHODS_GITLAB: FakeRoute = { body: { password: true, gitlab: true } }
const FACTORS: FakeRoute = { body: { factors: ['totp', 'passkey', 'recovery'] } }

beforeEach(() => {
  vi.mocked(isPasskeySupported).mockReturnValue(false)
})

afterEach(() => {
  vi.unstubAllGlobals()
  useAuthStore.getState().clear()
})

const fillCredentials = async (): Promise<void> => {
  await userEvent.type(await screen.findByLabelText('Adresse e-mail'), 'camille@example.com')
  await userEvent.type(screen.getByLabelText('Mot de passe', { exact: true }), 'un-mot-de-passe')
  await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }))
}

describe('connexion, premier pas', () => {
  it('propose GitLab en action principale quand le serveur le dit', async () => {
    mockAuthApi({
      'GET /api/auth/me': { status: 401 },
      'GET /api/auth/methods': METHODS_GITLAB,
    })
    renderWithProviders(<AppRoutes />, '/connexion')

    expect(await screen.findByRole('button', { name: 'Continuer avec GitLab' })).toBeInTheDocument()
    expect(screen.getByText('ou avec une adresse e-mail')).toBeInTheDocument()
  })

  it.each([
    ['GitLab refusé', { body: { password: true, gitlab: false } }],
    ['route absente', { status: 404 }],
  ] as const)(
    'ne montre pas GitLab : %s',
    async (_label: string, methods: FakeRoute): Promise<void> => {
      mockAuthApi({ 'GET /api/auth/me': { status: 401 }, 'GET /api/auth/methods': methods })
      renderWithProviders(<AppRoutes />, '/connexion')

      expect(await screen.findByLabelText('Adresse e-mail')).toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Continuer avec GitLab' }),
      ).not.toBeInTheDocument()
      expect(screen.queryByText('ou avec une adresse e-mail')).not.toBeInTheDocument()
    },
  )

  it("donne le focus au champ de l'adresse", async () => {
    mockAuthApi({ 'GET /api/auth/me': { status: 401 }, 'GET /api/auth/methods': { status: 404 } })
    renderWithProviders(<AppRoutes />, '/connexion')

    expect(await screen.findByLabelText('Adresse e-mail')).toHaveFocus()
  })

  it('signale les champs vides sans appeler le serveur', async () => {
    const { fetchMock } = mockAuthApi({
      'GET /api/auth/me': { status: 401 },
      'GET /api/auth/methods': { status: 404 },
    })
    renderWithProviders(<AppRoutes />, '/connexion')

    await userEvent.click(await screen.findByRole('button', { name: 'Se connecter' }))

    expect(screen.getByText('Saisissez votre adresse e-mail.')).toBeInTheDocument()
    expect(screen.getByText('Saisissez votre mot de passe.')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalledWith('/api/auth/login', expect.anything())
  })

  it('ne dit jamais pourquoi la connexion échoue : une phrase unique', async () => {
    mockAuthApi({
      'GET /api/auth/me': { status: 401 },
      'GET /api/auth/methods': { status: 404 },
      'POST /api/auth/login': { status: 401, body: { statusCode: 401, message: 'compte inconnu' } },
    })
    renderWithProviders(<AppRoutes />, '/connexion')

    await fillCredentials()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Adresse e-mail ou mot de passe incorrect.',
    )
    expect(screen.queryByText(/compte inconnu/)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Adresse e-mail')).toHaveAttribute('aria-invalid', 'true')
  })

  it('annonce un 429 par une phrase neutre', async () => {
    mockAuthApi({
      'GET /api/auth/me': { status: 401 },
      'GET /api/auth/methods': { status: 404 },
      'POST /api/auth/login': { status: 429, body: { statusCode: 429, message: 'verrou' } },
    })
    renderWithProviders(<AppRoutes />, '/connexion')

    await fillCredentials()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Trop de tentatives, réessayez plus tard.',
    )
    expect(screen.queryByText(/verrou/)).not.toBeInTheDocument()
  })
})

describe('connexion, second facteur', () => {
  const session = { open: false }

  const openSecondFactor = async (extra: Record<string, FakeRoute> = {}): Promise<void> => {
    session.open = false
    mockAuthApi({
      'GET /api/auth/me': sessionRoute(session, FAKE_ME),
      'GET /api/auth/methods': { status: 404 },
      'POST /api/auth/login': FACTORS,
      ...extra,
    })
    renderWithProviders(<AppRoutes />, '/connexion')
    await fillCredentials()
    await screen.findByRole('heading', { name: 'Seconde vérification' })
  }

  it("ouvre la session avec le code puis va à l'accueil", async () => {
    await openSecondFactor({
      'POST /api/auth/login/totp': (): { status: number } => {
        session.open = true

        return { status: 204 }
      },
    })

    await userEvent.keyboard('123456')

    expect(
      await screen.findByRole('heading', { name: "Aucun projet pour l'instant" }),
    ).toBeInTheDocument()
    await waitFor(() => expect(useAuthStore.getState().user?.email).toBe(FAKE_ME.email))
  })

  it('propose les autres facteurs du compte, sans la clé quand le navigateur ne la gère pas', async () => {
    await openSecondFactor()

    expect(
      screen.getByRole('button', { name: 'Utiliser un code de récupération' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retour à la connexion' })).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: "Utiliser une clé d'accès" }),
    ).not.toBeInTheDocument()
  })

  it('refuse un code incomplet sans appeler le serveur', async () => {
    const totp = vi.fn()
    await openSecondFactor({
      'POST /api/auth/login/totp': (): { status: number } => {
        totp()

        return { status: 204 }
      },
    })

    await userEvent.click(screen.getByRole('button', { name: 'Valider' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Saisissez les six chiffres du code.')
    expect(totp).not.toHaveBeenCalled()
  })

  it("dit « code incorrect » et reste sur place quand l'état en attente vit encore", async () => {
    await openSecondFactor({
      'POST /api/auth/login/totp': { status: 401 },
    })

    await userEvent.keyboard('123456')

    expect(await screen.findByRole('alert')).toHaveTextContent('Code incorrect.')
    expect(screen.getByRole('heading', { name: 'Seconde vérification' })).toBeInTheDocument()
  })

  it("revient aux identifiants avec un message quand l'état en attente a expiré", async () => {
    await openSecondFactor({
      'POST /api/auth/login/totp': { status: 401, body: { reason: 'pending_expired' } },
    })

    await userEvent.keyboard('123456')

    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Votre connexion a expiré.')
    expect(screen.getByLabelText('Mot de passe', { exact: true })).toHaveValue('')
  })

  it("passe au code de récupération et l'envoie en minuscules", async () => {
    const { sent } = mockAuthApi({
      'GET /api/auth/me': sessionRoute(session, FAKE_ME),
      'GET /api/auth/methods': { status: 404 },
      'POST /api/auth/login': FACTORS,
      'POST /api/auth/login/recovery': (): { status: number } => {
        session.open = true

        return { status: 204 }
      },
    })
    session.open = false
    renderWithProviders(<AppRoutes />, '/connexion')
    await fillCredentials()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Utiliser un code de récupération' }),
    )

    expect(await screen.findByRole('heading', { name: 'Code de récupération' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Code de récupération'), 'AAAAA-11111')
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }))

    expect(
      await screen.findByRole('heading', { name: "Aucun projet pour l'instant" }),
    ).toBeInTheDocument()
    expect(sent['POST /api/auth/login/recovery']).toEqual([{ code: 'aaaaa-11111' }])
  })

  it('revient aux identifiants par le lien de retour', async () => {
    await openSecondFactor()

    await userEvent.click(screen.getByRole('button', { name: 'Retour à la connexion' }))

    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
  })

  it("lance l'invite de la clé d'accès une seule fois puis ouvre la session", async () => {
    vi.mocked(isPasskeySupported).mockReturnValue(true)
    vi.mocked(promptAuthentication).mockResolvedValue({
      id: 'cred',
      rawId: 'cred',
      type: 'public-key',
      clientExtensionResults: {},
      response: { clientDataJSON: 'a', authenticatorData: 'b', signature: 'c' },
    })
    await openSecondFactor({
      'POST /api/auth/login/passkey/options': { body: { challenge: 'abc' } },
      'POST /api/auth/login/passkey/verify': (): { status: number } => {
        session.open = true

        return { status: 204 }
      },
    })
    await userEvent.click(screen.getByRole('button', { name: "Utiliser une clé d'accès" }))

    expect(
      await screen.findByRole('heading', { name: "Aucun projet pour l'instant" }),
    ).toBeInTheDocument()
    expect(promptAuthentication).toHaveBeenCalledTimes(1)
  })

  it("propose de réessayer quand le navigateur annule l'invite", async () => {
    vi.mocked(isPasskeySupported).mockReturnValue(true)
    vi.mocked(promptAuthentication).mockRejectedValue(new Error('cancelled'))
    await openSecondFactor({
      'POST /api/auth/login/passkey/options': { body: { challenge: 'abc' } },
    })
    await userEvent.click(screen.getByRole('button', { name: "Utiliser une clé d'accès" }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "La vérification par clé d'accès n'a pas abouti.",
    )
    await waitFor(() => expect(screen.getByRole('button', { name: 'Réessayer' })).toBeEnabled())
    expect(screen.getByRole('button', { name: 'Réessayer' })).toHaveFocus()
  })

  it("propose la clé d'accès quand le navigateur la gère", async () => {
    vi.mocked(isPasskeySupported).mockReturnValue(true)
    await openSecondFactor()

    expect(screen.getByRole('button', { name: "Utiliser une clé d'accès" })).toBeInTheDocument()
  })
})

describe('connexion, retour de GitLab', () => {
  beforeEach(() => {
    mockAuthApi({ 'GET /api/auth/me': { status: 401 }, 'GET /api/auth/methods': METHODS_GITLAB })
  })

  it('affiche la page « Demande envoyée » sans rien promettre', async () => {
    renderWithProviders(<AppRoutes />, '/connexion?sso=demande')

    expect(await screen.findByRole('heading', { name: 'Demande envoyée' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent("Aucune action n'est nécessaire")
    expect(screen.queryByLabelText('Adresse e-mail')).not.toBeInTheDocument()
  })

  it('affiche un échec neutre sur ?sso=refuse', async () => {
    renderWithProviders(<AppRoutes />, '/connexion?sso=refuse')

    expect(await screen.findByRole('heading', { name: 'Connexion impossible' })).toBeInTheDocument()
  })

  it('ignore toute autre valeur du paramètre', async () => {
    renderWithProviders(<AppRoutes />, '/connexion?sso=constructor')

    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
  })

  it('revient au formulaire par le lien de retour', async () => {
    renderWithProviders(<AppRoutes />, '/connexion?sso=demande')

    await userEvent.click(await screen.findByRole('button', { name: 'Retour à la connexion' }))

    expect(await screen.findByLabelText('Adresse e-mail')).toBeInTheDocument()
  })
})
