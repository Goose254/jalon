import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AccountSecurityPage } from '@/pages/account/AccountSecurityPage'
import { goToProvider } from '@/services/account/identity.service'
import { LOCAL_READS } from '@tests/utils/accountApi'
import { mockAuthApi, type FakeRoute } from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

vi.mock('@/services/account/identity.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/account/identity.service')>()),
  goToProvider: vi.fn(),
}))

const PASSWORD: string = 'mot-de-passe-actuel'
const METHODS: FakeRoute = { body: { password: true, gitlab: true, ssoLabel: 'Notre GitLab' } }
const NOT_LINKED: FakeRoute = { body: { linked: null } }
const LINKED: FakeRoute = {
  body: {
    linked: { provider: 'gitlab', username: 'camille', linkedAt: '2026-11-20T09:00:00.000Z' },
  },
}

const reads = (identity: FakeRoute): Record<string, FakeRoute> => ({
  ...LOCAL_READS,
  'GET /api/auth/methods': METHODS,
  'GET /api/account/identity': identity,
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.mocked(goToProvider).mockClear()
})

describe('connexion par le fournisseur, carte du compte', () => {
  it("n'apparaît pas quand l'instance n'a pas de connexion unique", async () => {
    mockAuthApi(LOCAL_READS)
    renderWithProviders(<AccountSecurityPage />)

    expect(
      await screen.findByRole('button', { name: 'Modifier le mot de passe' }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Connexion par/)).not.toBeInTheDocument()
  })

  it("compte non associé : redemande le mot de passe, démarre l'association et envoie vers le fournisseur", async () => {
    const { sent } = mockAuthApi({
      ...reads(NOT_LINKED),
      'POST /api/account/identity/link': {
        body: { url: 'https://gitlab.example.com/oauth/authorize?x=1' },
      },
    })
    renderWithProviders(<AccountSecurityPage />)

    expect(await screen.findByText('Connexion par Notre GitLab')).toBeInTheDocument()
    expect(
      await screen.findByText(
        'Votre mot de passe est redemandé, puis Notre GitLab confirme votre identité.',
      ),
    ).toBeInTheDocument()
    // Aucun texte de la page ne garde un paramètre de traduction non rempli.
    expect(document.body.textContent).not.toContain('{{')
    await userEvent.click(await screen.findByRole('button', { name: 'Associer mon compte' }))
    const dialog = await screen.findByRole('dialog', { name: 'Associer mon compte à Notre GitLab' })
    await userEvent.type(within(dialog).getByLabelText('Mot de passe actuel'), PASSWORD)
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Continuer vers Notre GitLab' }),
    )

    await waitFor(() =>
      expect(goToProvider).toHaveBeenCalledWith('https://gitlab.example.com/oauth/authorize?x=1'),
    )
    expect(sent['POST /api/account/identity/link']).toEqual([{ currentPassword: PASSWORD }])
  })

  it("refuse d'aller chez le fournisseur sur un mot de passe incorrect", async () => {
    mockAuthApi({ ...reads(NOT_LINKED), 'POST /api/account/identity/link': { status: 403 } })
    renderWithProviders(<AccountSecurityPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Associer mon compte' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Mot de passe actuel'), 'faux')
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Continuer vers Notre GitLab' }),
    )

    expect(await within(dialog).findByText('Mot de passe actuel incorrect.')).toBeInTheDocument()
    expect(goToProvider).not.toHaveBeenCalled()
  })

  it('compte associé : montre le nom chez le fournisseur et la date, et dissocie après le mot de passe', async () => {
    const { sent } = mockAuthApi({
      ...reads(LINKED),
      'DELETE /api/account/identity': { status: 204 },
    })
    renderWithProviders(<AccountSecurityPage />)

    expect(await screen.findByText('@camille')).toBeInTheDocument()
    expect(screen.getByText(/Associé depuis le/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Dissocier' }))
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Dissocier mon compte de Notre GitLab ?',
    })
    await userEvent.type(within(dialog).getByLabelText('Mot de passe actuel'), PASSWORD)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Dissocier' }))

    expect(
      await screen.findByText("Votre compte n'est plus associé à Notre GitLab."),
    ).toBeInTheDocument()
    expect(sent['DELETE /api/account/identity']).toEqual([{ currentPassword: PASSWORD }])
  })

  it('annonce le refus quand la dissociation ne laisserait aucun moyen de se connecter', async () => {
    mockAuthApi({ ...reads(LINKED), 'DELETE /api/account/identity': { status: 409 } })
    renderWithProviders(<AccountSecurityPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Dissocier' }))
    const dialog = await screen.findByRole('alertdialog')
    await userEvent.type(within(dialog).getByLabelText('Mot de passe actuel'), PASSWORD)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Dissocier' }))

    expect(
      await within(dialog).findByText(/ne laisserait aucun moyen de se connecter/),
    ).toBeInTheDocument()
  })

  it.each([
    ['lie', 'Votre compte est maintenant associé à Notre GitLab.'],
    ['pris', /déjà associé à un autre compte Jalon/],
    ['adresse', /n'a pas confirmé l'adresse e-mail de ce compte/],
    ['indisponible', /prévenez un administrateur/],
    ['echec', /L'association n'a pas pu aboutir/],
  ])('le retour ?sso=%s est annoncé', async (value, text) => {
    mockAuthApi(reads(NOT_LINKED))
    renderWithProviders(<AccountSecurityPage />, `/compte/securite?sso=${value}`)

    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it('ignore une valeur de retour inconnue', async () => {
    mockAuthApi(reads(NOT_LINKED))
    renderWithProviders(<AccountSecurityPage />, '/compte/securite?sso=nimporte-quoi')

    expect(await screen.findByText('Connexion par Notre GitLab')).toBeInTheDocument()
    expect(screen.queryByText(/nimporte-quoi/)).not.toBeInTheDocument()
    expect(screen.queryByText(/n'a pas pu aboutir/)).not.toBeInTheDocument()
  })
})
