import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AccountSecurityPage } from '@/pages/account/AccountSecurityPage'
import { goToProvider } from '@/services/account/identity.service'
import { GITLAB_SUMMARY, LOCAL_READS, LOCAL_SUMMARY } from '@tests/utils/accountApi'
import { mockAuthApi, type FakeRoute } from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

vi.mock('@/services/account/identity.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/account/identity.service')>()),
  goToProvider: vi.fn(),
}))

const NEW_PASSWORD: string = 'printemps-bleu-pale'
const METHODS: FakeRoute = { body: { password: true, gitlab: true, ssoLabel: 'Notre GitLab' } }
const LINKED: FakeRoute = {
  body: {
    linked: { provider: 'gitlab', username: 'camille', linkedAt: '2026-11-20T09:00:00.000Z' },
  },
}
const IN_ONE_MINUTE = (): string => new Date(Date.now() + 60_000).toISOString()

const summary = (patch: object): FakeRoute => ({
  body: { ...(GITLAB_SUMMARY as { body: object }).body, ...patch },
})

const reads = (security: FakeRoute): Record<string, FakeRoute> => ({
  ...LOCAL_READS,
  'GET /api/account/security': security,
  'GET /api/auth/methods': METHODS,
  'GET /api/account/identity': LINKED,
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.mocked(goToProvider).mockClear()
})

describe('sécurité d une session ouverte par le fournisseur', () => {
  it('dit comment le compte peut se connecter, et ce que protège un second facteur de Jalon', async () => {
    mockAuthApi(reads(summary({})))
    renderWithProviders(<AccountSecurityPage />)

    expect(await screen.findByText('Vous pouvez vous connecter avec Notre GitLab')).toBeVisible()
    expect(screen.getByText('Aucun mot de passe défini')).toBeVisible()
    expect(screen.getByText(/protège la connexion par mot de passe/)).toBeVisible()
    expect(screen.getByText(/s'appuie sur la protection de Notre GitLab/)).toBeVisible()
  })

  it('dit les deux façons de se connecter pour un compte à mot de passe associé', async () => {
    mockAuthApi(
      reads({
        body: {
          ...(LOCAL_SUMMARY as { body: object }).body,
          signInMethods: { password: true, provider: true },
        },
      }),
    )
    renderWithProviders(<AccountSecurityPage />)

    expect(await screen.findByText('Vous pouvez vous connecter avec Notre GitLab')).toBeVisible()
    expect(
      screen.getByText('Vous pouvez vous connecter avec votre mot de passe et un second facteur'),
    ).toBeVisible()
  })

  it('envoie confirmer son identité chez le fournisseur, depuis la page de sécurité', async () => {
    mockAuthApi({
      ...reads(summary({})),
      'POST /api/account/identity/reauth': {
        body: { url: 'https://gitlab.example.com/oauth/authorize?x=1' },
      },
    })
    renderWithProviders(<AccountSecurityPage />)

    await userEvent.click(
      (
        await screen.findAllByRole('button', { name: 'Confirmer avec Notre GitLab' })
      )[0] as HTMLElement,
    )

    await waitFor(() =>
      expect(goToProvider).toHaveBeenCalledWith('https://gitlab.example.com/oauth/authorize?x=1'),
    )
  })

  it("définit le premier mot de passe sans le demander quand l'identité vient d'être confirmée", async () => {
    const { sent } = mockAuthApi({
      ...reads(summary({ recentAuthUntil: IN_ONE_MINUTE() })),
      'POST /api/account/password': { status: 204 },
    })
    renderWithProviders(<AccountSecurityPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Définir un mot de passe' }))
    expect(screen.queryByLabelText('Mot de passe actuel')).toBeNull()
    await userEvent.type(screen.getByLabelText('Nouveau mot de passe'), NEW_PASSWORD)
    await userEvent.type(screen.getByLabelText('Confirmer le nouveau mot de passe'), NEW_PASSWORD)
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() =>
      expect(sent['POST /api/account/password']).toEqual([
        { recentAuth: true, newPassword: NEW_PASSWORD },
      ]),
    )
  })

  it("sans confirmation récente, le formulaire propose le fournisseur et n'envoie rien", async () => {
    const { sent } = mockAuthApi(reads(summary({})))
    renderWithProviders(<AccountSecurityPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Définir un mot de passe' }))

    expect(
      screen.getByText(/Ce compte n'a pas de mot de passe : confirmez votre identité/),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    expect(sent['POST /api/account/password']).toBeUndefined()
  })

  it("configure l'application d'authentification avec la confirmation récente, sans mot de passe", async () => {
    const { sent } = mockAuthApi({
      ...reads(summary({ recentAuthUntil: IN_ONE_MINUTE() })),
      'POST /api/account/totp/start': {
        body: {
          secret: 'JBSWY3DPEHPK3PXP',
          otpauthUri: 'otpauth://totp/Jalon:x?secret=JBSWY3DPEHPK3PXP',
        },
      },
    })
    renderWithProviders(<AccountSecurityPage />)

    await userEvent.click(await screen.findByRole('button', { name: /Configurer/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByLabelText('Mot de passe actuel')).toBeNull()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Continuer' }))

    await waitFor(() =>
      expect(sent['POST /api/account/totp/start']).toEqual([{ recentAuth: true }]),
    )
  })

  it('annonce une confirmation expirée (428) en des mots simples', async () => {
    mockAuthApi({
      ...reads(summary({ recentAuthUntil: IN_ONE_MINUTE() })),
      'POST /api/account/recovery-codes/regenerate': {
        status: 428,
        body: { statusCode: 428, reason: 'recent_auth_required' },
      },
    })
    renderWithProviders(<AccountSecurityPage />)

    await userEvent.click(await screen.findByRole('button', { name: /Régénérer/ }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Régénérer' }))

    expect(await within(dialog).findByText(/Votre confirmation d'identité a expiré/)).toBeVisible()
  })

  it('annonce le résultat du retour du fournisseur puis le retire de l adresse', async () => {
    mockAuthApi(reads(summary({ recentAuthUntil: IN_ONE_MINUTE() })))
    renderWithProviders(<AccountSecurityPage />, '/compte/securite?sso=confirme')

    expect(await screen.findByText(/Votre identité est confirmée par Notre GitLab/)).toBeVisible()
    expect(screen.getByText(/Identité confirmée jusqu'au/)).toBeVisible()
  })

  it('annonce une confirmation refusée', async () => {
    mockAuthApi(reads(summary({})))
    renderWithProviders(<AccountSecurityPage />, '/compte/securite?sso=confirmation-refusee')

    expect(
      await screen.findByText(/La confirmation de votre identité n'a pas abouti/),
    ).toBeVisible()
  })
})
