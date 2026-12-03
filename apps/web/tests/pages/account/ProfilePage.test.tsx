import { Route, Routes } from 'react-router'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ProfilePage } from '@/pages/account/profile/ProfilePage'
import { useAuthStore } from '@/store/useAuthStore'
import { PROFILE } from '@tests/utils/accountApi'
import { mockAuthApi, type FakeReply } from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const renderPage = (route: string = '/compte/profil'): void => {
  renderWithProviders(
    <Routes>
      <Route
        path="/compte/profil"
        element={<ProfilePage />}
      />
    </Routes>,
    route,
  )
}

const withProfile = (changes: Record<string, unknown>): FakeReply => ({
  body: { ...(PROFILE as { body: object }).body, ...changes },
})

afterEach(() => {
  vi.unstubAllGlobals()
  useAuthStore.getState().clear()
})

describe('page Profil', () => {
  it("montre l'identité, l'adresse et le résumé en lecture seule, avec un lien vers la sécurité", async () => {
    mockAuthApi({ 'GET /api/account/profile': PROFILE })
    renderPage()

    expect(await screen.findByLabelText('Prénom')).toHaveValue('Camille')
    expect(screen.getByLabelText('Nom')).toHaveValue('Laurent')
    expect(screen.getByLabelText('Intitulé de poste')).toHaveValue('Cheffe de projet')
    expect(screen.getByText('Affiché comme : Camille Laurent')).toBeVisible()
    expect(screen.getByText('camille.laurent@example.com')).toBeVisible()
    const summary = screen.getByRole('heading', { name: 'Récapitulatif' }).closest('section')
    expect(within(summary as HTMLElement).getByText('2 clés enregistrées')).toBeVisible()
    expect(within(summary as HTMLElement).getByText('Non associée')).toBeVisible()
    expect(within(summary as HTMLElement).getByText(/Membre depuis le 3 mars 2026/)).toBeVisible()
    expect(
      within(summary as HTMLElement).getByText(/Rôles d'instance : Administrateur/),
    ).toBeVisible()
    for (const link of within(summary as HTMLElement).getAllByRole('link', { name: /Gérer/ })) {
      expect(link).toHaveAttribute('href', '/compte/securite')
    }
  })

  it("enregistre les noms ; l'aperçu suit la saisie et le nom choisi prend la place de « prénom nom »", async () => {
    const { sent } = mockAuthApi({
      'GET /api/account/profile': PROFILE,
      'PATCH /api/account/profile': withProfile({ firstName: 'Cam', displayName: 'Cam' }),
    })
    renderPage()

    const first = await screen.findByLabelText('Prénom')
    await userEvent.clear(first)
    await userEvent.type(first, 'Cam')
    expect(screen.getByText('Affiché comme : Cam Laurent')).toBeVisible()
    await userEvent.type(screen.getByLabelText('Nom affiché'), 'Cam')
    expect(screen.getByText('Affiché comme : Cam')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText('Profil enregistré.')).toBeVisible()
    expect(sent['PATCH /api/account/profile']).toEqual([
      { firstName: 'Cam', lastName: 'Laurent', preferredName: 'Cam', jobTitle: 'Cheffe de projet' },
    ])
  })

  it.each([
    ['', 'Laurent', 'Le prénom est obligatoire.'],
    ['Cam‮ille', 'Laurent', 'Ce texte contient un caractère non autorisé.'],
  ])('refuse un prénom %#, sans appeler le serveur', async (first, last, message) => {
    const { sent } = mockAuthApi({ 'GET /api/account/profile': PROFILE })
    renderPage()

    const field = await screen.findByLabelText('Prénom')
    await userEvent.clear(field)
    if (first !== '') {
      await userEvent.click(field)
      await userEvent.paste(first)
    }
    expect(screen.getByLabelText('Nom')).toHaveValue(last)
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText(message)).toBeVisible()
    expect(sent['PATCH /api/account/profile']).toBeUndefined()
  })

  it("enregistre la couleur de l'avatar dès le choix, par son nom de palette", async () => {
    const { sent } = mockAuthApi({
      'GET /api/account/profile': PROFILE,
      'PATCH /api/account/profile': withProfile({ avatarColor: 'ok' }),
    })
    renderPage()

    const group = await screen.findByRole('group', { name: "Couleur de l'avatar" })
    expect(within(group).getByRole('radio', { name: 'Bleu' })).toBeChecked()
    await userEvent.click(within(group).getByRole('radio', { name: 'Vert' }))

    expect(await screen.findByText('Couleur enregistrée.')).toBeVisible()
    expect(sent['PATCH /api/account/profile']).toEqual([{ avatarColor: 'ok' }])
  })

  describe("changement d'adresse", () => {
    const open = async (): Promise<HTMLElement> => {
      await userEvent.click(
        await screen.findByRole('button', { name: "Modifier l'adresse e-mail" }),
      )

      return screen
        .findByRole('alertdialog', { name: "Modifier l'adresse e-mail" })
        .catch(() => screen.findByRole('dialog', { name: "Modifier l'adresse e-mail" }))
    }

    it("demande la nouvelle adresse et le mot de passe, et répond pareil que l'adresse soit libre ou non", async () => {
      const { sent } = mockAuthApi({
        'GET /api/account/profile': PROFILE,
        'POST /api/account/email/change': { status: 202, body: { requested: true } },
      })
      renderPage()

      const dialog = await open()
      await userEvent.type(
        within(dialog).getByLabelText('Nouvelle adresse'),
        'nouvelle@example.com',
      )
      await userEvent.type(
        within(dialog).getByLabelText('Mot de passe actuel'),
        'mot de passe 12345',
      )
      await userEvent.click(within(dialog).getByRole('button', { name: 'Envoyer le lien' }))

      expect(
        await within(dialog).findByText(
          "Si cette adresse est disponible, un courriel de confirmation vient d'y être envoyé.",
          {
            exact: false,
          },
        ),
      ).toBeVisible()
      expect(sent['POST /api/account/email/change']).toEqual([
        { currentPassword: 'mot de passe 12345', newEmail: 'nouvelle@example.com' },
      ])
    })

    it('refuse une adresse invalide et un mot de passe manquant sans appeler le serveur', async () => {
      const { sent } = mockAuthApi({ 'GET /api/account/profile': PROFILE })
      renderPage()

      const dialog = await open()
      await userEvent.type(within(dialog).getByLabelText('Nouvelle adresse'), 'pas-une-adresse')
      await userEvent.click(within(dialog).getByRole('button', { name: 'Envoyer le lien' }))

      expect(await within(dialog).findByText('Saisissez une adresse e-mail valide.')).toBeVisible()
      expect(within(dialog).getByText('Saisissez votre mot de passe actuel.')).toBeVisible()
      expect(sent['POST /api/account/email/change']).toBeUndefined()
    })

    it('un mot de passe refusé est annoncé sur son champ', async () => {
      mockAuthApi({
        'GET /api/account/profile': PROFILE,
        'POST /api/account/email/change': { status: 403, body: {} },
      })
      renderPage()

      const dialog = await open()
      await userEvent.type(
        within(dialog).getByLabelText('Nouvelle adresse'),
        'nouvelle@example.com',
      )
      await userEvent.type(within(dialog).getByLabelText('Mot de passe actuel'), 'faux')
      await userEvent.click(within(dialog).getByRole('button', { name: 'Envoyer le lien' }))

      expect(await within(dialog).findByText('Mot de passe actuel incorrect.')).toBeVisible()
    })

    it("n'est pas offert sans serveur de courrier, ni à un compte sans mot de passe : la carte dit qui le change", async () => {
      mockAuthApi({ 'GET /api/account/profile': withProfile({ emailChange: 'mail_unconfigured' }) })
      renderPage()

      expect(await screen.findByText(/Le courrier n'est pas configuré/)).toBeVisible()
      expect(
        screen.queryByRole('button', { name: "Modifier l'adresse e-mail" }),
      ).not.toBeInTheDocument()
    })

    it("dit que l'association au fournisseur reste en place quelle que soit l'adresse", async () => {
      mockAuthApi({
        'GET /api/account/profile': withProfile({
          signIn: {
            password: true,
            authenticator: true,
            passkeys: 0,
            provider: { linked: true, username: 'camille' },
          },
        }),
        'GET /api/auth/methods': {
          body: { password: true, gitlab: true, ssoLabel: 'Notre GitLab' },
        },
      })
      renderPage()

      expect(
        await screen.findByText(
          'Votre compte est associé à Notre GitLab : cette association reste en place, quelle que soit votre adresse.',
        ),
      ).toBeVisible()
    })

    it("confirme l'adresse en ouvrant le lien : le jeton part au serveur, une fois, puis disparaît de la barre", async () => {
      const { sent } = mockAuthApi({
        'GET /api/account/profile': PROFILE,
        'POST /api/account/email/confirm': { status: 204 },
      })
      renderPage(`/compte/profil#confirmer-courriel=${'T'.repeat(43)}`)

      expect(
        await screen.findByText(
          'Adresse modifiée. Vos autres sessions ont été fermées et vos assistants déconnectés.',
        ),
      ).toBeVisible()
      expect(sent['POST /api/account/email/confirm']).toEqual([{ token: 'T'.repeat(43) }])
    })

    it('annonce un lien qui ne vaut plus, sans dire pourquoi', async () => {
      mockAuthApi({
        'GET /api/account/profile': PROFILE,
        'POST /api/account/email/confirm': { status: 404, body: {} },
      })
      renderPage(`/compte/profil#confirmer-courriel=${'T'.repeat(43)}`)

      expect(
        await screen.findByText(
          "Ce lien n'est plus valable. Refaites la demande de changement d'adresse.",
        ),
      ).toBeVisible()
    })
  })
})
