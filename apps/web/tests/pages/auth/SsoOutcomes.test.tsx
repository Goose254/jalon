import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/router/AppRoutes'
import { useAuthStore } from '@/store/useAuthStore'
import { mockAuthApi } from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

afterEach(() => {
  useAuthStore.getState().clear()
})

beforeEach(() => {
  mockAuthApi({
    'GET /api/auth/me': { status: 401 },
    'GET /api/auth/methods': { body: { password: true, gitlab: true, ssoLabel: 'Notre GitLab' } },
  })
})

/** Valeur du paramètre, titre et phrase d'explication de chaque classe d'issue du retour du fournisseur. */
const CLASSES: [string, string, RegExp][] = [
  ['refuse', 'Connexion impossible', /La connexion avec Notre GitLab n'a pas pu aboutir/],
  [
    'indisponible',
    'Connexion impossible pour le moment',
    /Réessayez ; si cela persiste, prévenez un administrateur/,
  ],
  ['adresse', 'Adresse non confirmée', /n'a pas confirmé votre adresse e-mail/],
  ['demande-refusee', 'Demande refusée', /refusée par un administrateur/],
  ['desactive', 'Compte désactivé', /Ce compte a été désactivé/],
]

describe('connexion, issues du retour du fournisseur', () => {
  it.each(CLASSES)('?sso=%s affiche « %s » et sa phrase', async (value, title, lead) => {
    renderWithProviders(<AppRoutes />, `/connexion?sso=${value}`)

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(await screen.findByText(lead)).toBeInTheDocument()
    expect(screen.queryByLabelText('Adresse e-mail')).not.toBeInTheDocument()
  })

  it('« demande » dit que la demande est partie et ajoute la phrase valable pour tout le monde', async () => {
    renderWithProviders(<AppRoutes />, '/connexion?sso=demande')

    expect(await screen.findByRole('heading', { name: 'Demande envoyée' })).toBeInTheDocument()
    expect(screen.getByText(/transmise aux administrateurs de Jalon/)).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Si vous avez déjà un compte, connectez-vous avec votre mot de passe puis associez Notre GitLab depuis Compte > Sécurité.',
      ),
    )
  })

  it("une valeur inconnue ou hostile n'est ni affichée ni suivie", async () => {
    renderWithProviders(<AppRoutes />, '/connexion?sso=%3Cb%3Epirate%3C%2Fb%3E')

    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
    expect(screen.queryByText(/pirate/)).not.toBeInTheDocument()
  })
})
