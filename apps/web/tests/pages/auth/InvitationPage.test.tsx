import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/router/AppRoutes'
import { isPasskeySupported, promptRegistration } from '@/services/auth/webauthn.service'
import { useAuthStore } from '@/store/useAuthStore'
import {
  FAKE_ME,
  FAKE_RECOVERY_CODES,
  mockAuthApi,
  sessionRoute,
  type FakeRoute,
} from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

vi.mock('@/services/auth/webauthn.service', () => ({
  isPasskeySupported: vi.fn((): boolean => false),
  promptRegistration: vi.fn(),
}))

const ROUTE: string = '/invitation/tok'
const INVITE: FakeRoute = { body: { email: 'antoine.lefevre@example.com', purpose: 'invite' } }
const RESET: FakeRoute = { body: { email: 'antoine.lefevre@example.com', purpose: 'reset' } }
const PASSWORD: string = 'printemps-bleu-pale'

beforeEach(() => {
  vi.mocked(isPasskeySupported).mockReturnValue(false)
})

afterEach(() => {
  vi.unstubAllGlobals()
  useAuthStore.getState().clear()
})

const baseRoutes = (invitation: FakeRoute, gitlab: boolean): Record<string, FakeRoute> => ({
  'GET /api/auth/me': { status: 401 },
  'GET /api/auth/methods': { body: { password: true, gitlab } },
  'GET /api/auth/invitations/tok': invitation,
})

const typePasswords = async (password: string, confirmation: string = password): Promise<void> => {
  await userEvent.type(await screen.findByLabelText('Mot de passe', { exact: true }), password)
  await userEvent.type(screen.getByLabelText('Confirmer le mot de passe'), confirmation)
}

describe("lien d'invitation", () => {
  it('affiche une page neutre pour un lien mort', async () => {
    mockAuthApi({ 'GET /api/auth/me': { status: 401 }, 'GET /api/auth/methods': { status: 404 } })
    renderWithProviders(<AppRoutes />, ROUTE)

    expect(
      await screen.findByRole('heading', { name: 'Lien invalide ou expiré' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Aller à la connexion' })).toHaveFocus()
  })

  it("renvoie une personne déjà connectée à l'accueil", async () => {
    mockAuthApi({ 'GET /api/auth/me': { body: FAKE_ME }, 'GET /api/auth/invitations/tok': INVITE })
    renderWithProviders(<AppRoutes />, ROUTE)

    expect(
      await screen.findByRole('heading', { name: "Aucun projet pour l'instant" }),
    ).toBeInTheDocument()
  })

  it('propose GitLab ou un mot de passe à une invitation quand GitLab est offert', async () => {
    mockAuthApi(baseRoutes(INVITE, true))
    renderWithProviders(<AppRoutes />, ROUTE)

    expect(await screen.findByRole('heading', { name: 'Bienvenue sur Jalon' })).toBeInTheDocument()
    expect(screen.getByText('antoine.lefevre@example.com')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continuer avec GitLab' })).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: undefined, current: 'step' })).toHaveTextContent(
      'Méthode',
    )

    await userEvent.click(screen.getByRole('button', { name: 'Créer un mot de passe' }))

    expect(
      await screen.findByRole('heading', { name: 'Créez votre mot de passe' }),
    ).toBeInTheDocument()
  })

  it("va droit au mot de passe quand GitLab n'est pas offert, sans étape de méthode", async () => {
    mockAuthApi(baseRoutes(INVITE, false))
    renderWithProviders(<AppRoutes />, ROUTE)

    expect(
      await screen.findByRole('heading', { name: 'Créez votre mot de passe' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('GitLab ou mot de passe')).not.toBeInTheDocument()
  })

  it('ne propose que le mot de passe pour une réinitialisation, avec son vocabulaire', async () => {
    mockAuthApi(baseRoutes(RESET, true))
    renderWithProviders(<AppRoutes />, ROUTE)

    expect(
      await screen.findByRole('heading', { name: 'Choisissez un nouveau mot de passe' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Continuer avec GitLab' })).not.toBeInTheDocument()
    expect(screen.getByText('Retrouvez votre accès.')).toBeInTheDocument()
  })
})

describe('mot de passe', () => {
  it('suit la force à la saisie', async () => {
    mockAuthApi(baseRoutes(INVITE, false))
    renderWithProviders(<AppRoutes />, ROUTE)

    const field = await screen.findByLabelText('Mot de passe', { exact: true })
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '0')
    await userEvent.type(field, 'printemps-bleu')

    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '2')
    expect(screen.getByText('Force : correcte')).toBeInTheDocument()
  })

  it('refuse moins de douze caractères et une confirmation différente', async () => {
    const { fetchMock } = mockAuthApi(baseRoutes(INVITE, false))
    renderWithProviders(<AppRoutes />, ROUTE)

    await typePasswords('trop-court')
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    expect(
      screen.getByText('Le mot de passe doit contenir au moins 12 caractères.'),
    ).toBeInTheDocument()

    await userEvent.clear(screen.getByLabelText('Mot de passe', { exact: true }))
    await userEvent.type(screen.getByLabelText('Mot de passe', { exact: true }), PASSWORD)
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    expect(screen.getByText('Les deux mots de passe ne correspondent pas.')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/auth/invitations/tok/password',
      expect.anything(),
    )
  })

  it.each([
    ['too_short', 'Le mot de passe doit contenir au moins 12 caractères.'],
    ['too_long', 'Ce mot de passe est trop long.'],
    ['common', 'Ce mot de passe est trop courant. Choisissez-en un autre.'],
  ])(
    'rend le motif %s du serveur en phrase',
    async (reason: string, message: string): Promise<void> => {
      mockAuthApi({
        ...baseRoutes(INVITE, false),
        'POST /api/auth/invitations/tok/password': {
          status: 400,
          body: { statusCode: 400, message: 'Mot de passe refusé.', reason },
        },
      })
      renderWithProviders(<AppRoutes />, ROUTE)

      await typePasswords(PASSWORD)
      await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))

      expect(await screen.findByText(message)).toBeInTheDocument()
    },
  )

  it('affiche la page du lien mort quand le serveur répond 404', async () => {
    mockAuthApi({
      ...baseRoutes(INVITE, false),
      'POST /api/auth/invitations/tok/password': { status: 404 },
    })
    renderWithProviders(<AppRoutes />, ROUTE)

    await typePasswords(PASSWORD)
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))

    expect(
      await screen.findByRole('heading', { name: 'Lien invalide ou expiré' }),
    ).toBeInTheDocument()
  })

  it('annonce un 429 par une phrase neutre', async () => {
    mockAuthApi({
      ...baseRoutes(INVITE, false),
      'POST /api/auth/invitations/tok/password': { status: 429 },
    })
    renderWithProviders(<AppRoutes />, ROUTE)

    await typePasswords(PASSWORD)
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Trop de tentatives, réessayez plus tard.',
    )
  })
})

describe("activation avec une clé d'accès", () => {
  const routes: Record<string, FakeRoute> = {
    ...baseRoutes(INVITE, false),
    'POST /api/auth/invitations/tok/password': { body: { stage: 'enrollment' } },
    'POST /api/auth/enrollment/passkey/options': { body: { challenge: 'abc' } },
    'POST /api/auth/enrollment/passkey/verify': { body: { recoveryCodes: FAKE_RECOVERY_CODES } },
  }

  const attestation = {
    id: 'cred',
    rawId: 'cred',
    type: 'public-key',
    clientExtensionResults: {},
    response: { clientDataJSON: 'a', attestationObject: 'b' },
  } as const

  const reachPasskey = async (): Promise<void> => {
    vi.mocked(isPasskeySupported).mockReturnValue(true)
    renderWithProviders(<AppRoutes />, ROUTE)
    await typePasswords(PASSWORD)
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    await userEvent.click(await screen.findByRole('radio', { name: /Clé d'accès/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    await screen.findByRole('heading', { name: "Clé d'accès" })
  }

  it('enregistre la clé après un clic puis montre les codes de secours', async () => {
    vi.mocked(promptRegistration).mockResolvedValue(attestation)
    mockAuthApi(routes)
    await reachPasskey()

    expect(promptRegistration).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: "Enregistrer une clé d'accès" }))

    expect(
      await screen.findByRole('heading', { name: 'Codes de récupération' }),
    ).toBeInTheDocument()
    expect(screen.getByText("Clé d'accès enregistrée.")).toBeInTheDocument()
  })

  it('dit que la clé est déjà enregistrée sur un 409', async () => {
    vi.mocked(promptRegistration).mockResolvedValue(attestation)
    mockAuthApi({ ...routes, 'POST /api/auth/enrollment/passkey/verify': { status: 409 } })
    await reachPasskey()

    await userEvent.click(screen.getByRole('button', { name: "Enregistrer une clé d'accès" }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Cette clé d'accès est déjà enregistrée.",
    )
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })
})

describe("activation avec l'application d'authentification", () => {
  const session = { open: false }

  const routes = (): Record<string, FakeRoute> => ({
    ...baseRoutes(INVITE, false),
    'GET /api/auth/me': sessionRoute(session, FAKE_ME),
    'POST /api/auth/invitations/tok/password': { body: { stage: 'enrollment' } },
    'POST /api/auth/enrollment/totp/start': {
      body: {
        secret: 'JBSWY3DPEHPK3PXP',
        otpauthUri: 'otpauth://totp/Jalon:a@example.com?secret=JBSWY3DPEHPK3PXP',
      },
    },
    'POST /api/auth/enrollment/totp/confirm': { body: { recoveryCodes: FAKE_RECOVERY_CODES } },
    'POST /api/auth/enrollment/complete': (): { body: unknown } => {
      session.open = true

      return { body: FAKE_ME }
    },
  })

  const reachTotp = async (): Promise<void> => {
    renderWithProviders(<AppRoutes />, ROUTE)
    await typePasswords(PASSWORD)
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    await screen.findByRole('heading', { name: 'Seconde vérification' })
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    await screen.findByRole('heading', { name: "Application d'authentification" })
  }

  it("cache le choix de la clé d'accès quand le navigateur ne la gère pas", async () => {
    session.open = false
    mockAuthApi(routes())
    renderWithProviders(<AppRoutes />, ROUTE)

    await typePasswords(PASSWORD)
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))

    expect(
      await screen.findByRole('radio', { name: /Application d'authentification/ }),
    ).toBeChecked()
    expect(screen.queryByRole('radio', { name: /Clé d'accès/ })).not.toBeInTheDocument()
  })

  it("montre le code QR, la clé à saisir, puis les codes de secours et ouvre l'application", async () => {
    session.open = false
    const { sent } = mockAuthApi(routes())
    await reachTotp()

    expect(await screen.findByRole('img', { name: /Code QR/ })).toBeInTheDocument()
    expect(screen.getByText('JBSW Y3DP EHPK 3PXP')).toBeInTheDocument()

    await userEvent.keyboard('123456')

    expect(
      await screen.findByRole('heading', { name: 'Codes de récupération' }),
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole('list', { name: 'Codes de récupération' })).getAllByRole('listitem'),
    ).toHaveLength(10)
    expect(sent['POST /api/auth/enrollment/totp/confirm']).toEqual([{ code: '123456' }])

    const finish = screen.getByRole('button', { name: 'Terminer et accéder à Jalon' })
    expect(finish).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox'))
    expect(finish).toBeEnabled()
    await userEvent.click(finish)

    expect(
      await screen.findByRole('heading', { name: "Aucun projet pour l'instant" }),
    ).toBeInTheDocument()
    expect(sent['POST /api/auth/enrollment/complete']).toEqual([{ acknowledged: true }])
    await waitFor(() => expect(useAuthStore.getState().user?.email).toBe(FAKE_ME.email))
  })

  it('refuse un code incomplet sans appeler le serveur', async () => {
    session.open = false
    const { fetchMock } = mockAuthApi(routes())
    await reachTotp()
    await screen.findByRole('img', { name: /Code QR/ })

    await userEvent.click(screen.getByRole('button', { name: 'Vérifier et continuer' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Saisissez les six chiffres du code.')
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/auth/enrollment/totp/confirm',
      expect.anything(),
    )
  })

  it('dit « code incorrect » sur un 400 et reste sur place', async () => {
    session.open = false
    mockAuthApi({
      ...routes(),
      'POST /api/auth/enrollment/totp/confirm': {
        status: 400,
        body: { message: 'Code invalide.' },
      },
    })
    await reachTotp()
    await screen.findByRole('img', { name: /Code QR/ })

    await userEvent.keyboard('123456')

    expect(await screen.findByRole('alert')).toHaveTextContent('Code incorrect.')
    expect(
      screen.getByRole('heading', { name: "Application d'authentification" }),
    ).toBeInTheDocument()
  })

  it("revient au mot de passe avec un message quand l'état d'activation a expiré", async () => {
    session.open = false
    mockAuthApi({
      ...routes(),
      'POST /api/auth/enrollment/totp/confirm': { status: 401 },
    })
    await reachTotp()
    await screen.findByRole('img', { name: /Code QR/ })

    await userEvent.keyboard('123456')

    expect(
      await screen.findByRole('heading', { name: 'Créez votre mot de passe' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent("Votre session d'activation a expiré.")
  })

  it('ne garde ni le secret ni les codes dans le stockage du navigateur', async () => {
    session.open = false
    mockAuthApi(routes())
    await reachTotp()
    await screen.findByRole('img', { name: /Code QR/ })
    await userEvent.keyboard('123456')
    await screen.findByRole('heading', { name: 'Codes de récupération' })

    const stored: string =
      JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage })
    expect(stored).not.toContain('JBSWY3DPEHPK3PXP')
    expect(stored).not.toContain(FAKE_RECOVERY_CODES[0])
    expect(JSON.stringify(useAuthStore.getState())).not.toContain('JBSWY3DPEHPK3PXP')
  })
})
