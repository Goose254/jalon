import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AccountSecurityPage } from '@/pages/account/AccountSecurityPage'
import { isPasskeySupported, promptRegistration } from '@/services/auth/webauthn.service'
import { LOCAL_READS } from '@tests/utils/accountApi'
import { FAKE_RECOVERY_CODES, mockAuthApi, type FakeRoute } from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

vi.mock('@/services/auth/webauthn.service', () => ({
  isPasskeySupported: vi.fn((): boolean => true),
  promptRegistration: vi.fn(),
}))

const PASSWORD: string = 'mot-de-passe-actuel'
const NEW_PASSWORD: string = 'printemps-bleu-pale'

beforeEach(() => {
  vi.mocked(isPasskeySupported).mockReturnValue(true)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const openDialog = async (
  button: string,
  dialogName: string,
  role: 'dialog' | 'alertdialog' = 'dialog',
): Promise<HTMLElement> => {
  renderWithProviders(<AccountSecurityPage />)
  await userEvent.click(await screen.findByRole('button', { name: button }))

  return screen.findByRole(role, { name: dialogName })
}

describe('mot de passe', () => {
  const fill = async (current: string, next: string): Promise<void> => {
    renderWithProviders(<AccountSecurityPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Modifier le mot de passe' }))
    await userEvent.type(screen.getByLabelText('Mot de passe actuel'), current)
    await userEvent.type(screen.getByLabelText('Nouveau mot de passe'), next)
    await userEvent.type(screen.getByLabelText('Confirmer le nouveau mot de passe'), next)
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
  }

  it('envoie les deux mots de passe et annonce la fermeture des autres sessions', async () => {
    const { sent } = mockAuthApi({ ...LOCAL_READS, 'POST /api/account/password': { status: 204 } })
    await fill(PASSWORD, NEW_PASSWORD)

    expect(
      await screen.findByText(
        'Mot de passe modifié. Vos autres sessions ont été fermées et vos assistants déconnectés.',
      ),
    ).toBeInTheDocument()
    expect(sent['POST /api/account/password']).toEqual([
      { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
    ])
    expect(screen.queryByLabelText('Mot de passe actuel')).not.toBeInTheDocument()
  })

  it('coche les règles pendant la saisie, annonce ses effets et refuse deux saisies différentes', async () => {
    const { sent } = mockAuthApi(LOCAL_READS)
    renderWithProviders(<AccountSecurityPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Modifier le mot de passe' }))
    const rules = screen.getByRole('group', { name: 'Règles du mot de passe' })

    expect(within(rules).getByText('Au moins 12 caractères').closest('li')).toHaveAttribute(
      'data-met',
      'false',
    )
    await userEvent.type(screen.getByLabelText('Nouveau mot de passe'), NEW_PASSWORD)
    expect(within(rules).getByText('Au moins 12 caractères').closest('li')).toHaveAttribute(
      'data-met',
      'true',
    )
    expect(screen.getByText(/vos autres sessions seront fermées et vos assistants/)).toBeVisible()

    await userEvent.type(screen.getByLabelText('Mot de passe actuel'), PASSWORD)
    await userEvent.type(
      screen.getByLabelText('Confirmer le nouveau mot de passe'),
      'autre chose 91',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText('Les deux mots de passe ne sont pas identiques.')).toBeVisible()
    expect(sent['POST /api/account/password']).toBeUndefined()
  })

  it('refuse un nouveau mot de passe trop court sans appeler le serveur', async () => {
    const { sent } = mockAuthApi(LOCAL_READS)
    await fill(PASSWORD, 'court')

    expect(
      await screen.findByText('Le mot de passe doit contenir au moins 12 caractères.'),
    ).toBeInTheDocument()
    expect(sent['POST /api/account/password']).toBeUndefined()
  })

  it.each([
    [{ status: 403 }, 'Mot de passe actuel incorrect.'],
    [{ status: 429 }, 'Trop de tentatives, réessayez plus tard.'],
    [
      { status: 400, body: { reason: 'common' } },
      'Ce mot de passe est trop courant. Choisissez-en un autre.',
    ],
  ] as const)('traduit la réponse %j', async (reply: FakeRoute, message: string): Promise<void> => {
    mockAuthApi({ ...LOCAL_READS, 'POST /api/account/password': reply })
    await fill(PASSWORD, NEW_PASSWORD)

    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.getByLabelText('Mot de passe actuel')).toBeInTheDocument()
  })
})

describe("application d'authentification", () => {
  it('remplace : mot de passe, code QR et clé, puis le code', async () => {
    const { sent } = mockAuthApi({
      ...LOCAL_READS,
      'POST /api/account/totp/start': {
        body: {
          secret: 'JBSWY3DPEHPK3PXP',
          otpauthUri: 'otpauth://totp/Jalon:camille.laurent@example.com?secret=JBSWY3DPEHPK3PXP',
        },
      },
      'POST /api/account/totp/confirm': { status: 204 },
    })
    const dialog = await openDialog('Remplacer', "Remplacer l'application d'authentification")
    await userEvent.type(within(dialog).getByLabelText('Mot de passe actuel'), PASSWORD)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Continuer' }))

    expect(await within(dialog).findByText('JBSW Y3DP EHPK 3PXP')).toBeInTheDocument()
    await userEvent.keyboard('123456')

    expect(
      await screen.findByText(
        "Application d'authentification remplacée. Vos assistants ont été déconnectés.",
      ),
    ).toBeInTheDocument()
    expect(sent['POST /api/account/totp/start']).toEqual([{ currentPassword: PASSWORD }])
    expect(sent['POST /api/account/totp/confirm']).toEqual([
      { currentPassword: PASSWORD, code: '123456' },
    ])
  })

  it('retire après confirmation par le mot de passe', async () => {
    const { sent } = mockAuthApi({
      ...LOCAL_READS,
      'DELETE /api/account/totp': { status: 204 },
    })
    const dialog = await openDialog(
      'Retirer',
      "Retirer l'application d'authentification ?",
      'alertdialog',
    )
    await userEvent.type(within(dialog).getByLabelText('Mot de passe actuel'), PASSWORD)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Retirer' }))

    expect(await screen.findByText("Application d'authentification retirée.")).toBeInTheDocument()
    expect(sent['DELETE /api/account/totp']).toEqual([{ currentPassword: PASSWORD }])
  })

  it('annonce un 409 : dernier second facteur', async () => {
    mockAuthApi({ ...LOCAL_READS, 'DELETE /api/account/totp': { status: 409 } })
    const dialog = await openDialog(
      'Retirer',
      "Retirer l'application d'authentification ?",
      'alertdialog',
    )
    await userEvent.type(within(dialog).getByLabelText('Mot de passe actuel'), PASSWORD)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Retirer' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      "C'est votre seule seconde vérification : elle ne peut pas être retirée.",
    )
  })
})

describe('codes de récupération', () => {
  it('montre les dix nouveaux codes une fois, puis les efface à la fermeture', async () => {
    const { sent } = mockAuthApi({
      ...LOCAL_READS,
      'POST /api/account/recovery-codes/regenerate': {
        body: { recoveryCodes: FAKE_RECOVERY_CODES },
      },
    })
    const dialog = await openDialog('Régénérer les codes', 'Régénérer les codes de récupération')
    await userEvent.type(within(dialog).getByLabelText('Mot de passe actuel'), PASSWORD)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Régénérer' }))

    const list = await screen.findByRole('list', { name: 'Codes de récupération' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(10)
    expect(within(dialog).getByRole('button', { name: 'Copier' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Télécharger' })).toBeInTheDocument()
    expect(sent['POST /api/account/recovery-codes/regenerate']).toEqual([
      { currentPassword: PASSWORD },
    ])

    await userEvent.keyboard('{Escape}')

    await waitFor(() =>
      expect(screen.queryByRole('list', { name: 'Codes de récupération' })).not.toBeInTheDocument(),
    )
    expect(screen.queryByText(FAKE_RECOVERY_CODES[0] as string)).not.toBeInTheDocument()
  })

  it('refuse un mot de passe actuel incorrect', async () => {
    mockAuthApi({
      ...LOCAL_READS,
      'POST /api/account/recovery-codes/regenerate': { status: 403 },
    })
    const dialog = await openDialog('Régénérer les codes', 'Régénérer les codes de récupération')
    await userEvent.type(within(dialog).getByLabelText('Mot de passe actuel'), 'faux')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Régénérer' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Mot de passe actuel incorrect.',
    )
  })
})

describe("clés d'accès", () => {
  it('renomme une clé sans redemander le mot de passe', async () => {
    const { sent } = mockAuthApi({
      ...LOCAL_READS,
      'PATCH /api/account/passkeys/k2': { status: 204 },
    })
    const dialog = await openDialog(
      "Renommer la clé d'accès Clé de sécurité",
      "Renommer cette clé d'accès",
    )
    const name = within(dialog).getByLabelText('Nom de la clé')
    await userEvent.clear(name)
    await userEvent.type(name, 'Clé du bureau')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Renommer' }))

    expect(await screen.findByText("Clé d'accès renommée.")).toBeInTheDocument()
    expect(sent['PATCH /api/account/passkeys/k2']).toEqual([{ name: 'Clé du bureau' }])
    expect(within(dialog).queryByLabelText('Mot de passe actuel')).not.toBeInTheDocument()
  })

  it("ouvre l'invite du navigateur au clic, puis vérifie la clé", async () => {
    vi.mocked(promptRegistration).mockResolvedValue({ id: 'cred' } as never)
    const { sent } = mockAuthApi({
      ...LOCAL_READS,
      'POST /api/account/passkeys/options': { body: { challenge: 'abc' } },
      'POST /api/account/passkeys/verify': { status: 201, body: {} },
    })
    renderWithProviders(<AccountSecurityPage />)

    await userEvent.click(await screen.findByRole('button', { name: "Ajouter une clé d'accès" }))
    const dialog = await screen.findByRole('dialog', { name: "Ajouter une clé d'accès" })
    await userEvent.type(within(dialog).getByLabelText('Mot de passe actuel'), PASSWORD)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Continuer' }))

    expect(await screen.findByText("Clé d'accès ajoutée.")).toBeInTheDocument()
    expect(promptRegistration).toHaveBeenCalledWith({ challenge: 'abc' })
    expect(sent['POST /api/account/passkeys/options']).toEqual([{ currentPassword: PASSWORD }])
    expect(sent['POST /api/account/passkeys/verify']).toEqual([{ response: { id: 'cred' } }])
  })

  it('annonce un refus du navigateur sans appeler la vérification', async () => {
    vi.mocked(promptRegistration).mockRejectedValue(new Error('annulé'))
    const { sent } = mockAuthApi({
      ...LOCAL_READS,
      'POST /api/account/passkeys/options': { body: { challenge: 'abc' } },
    })
    renderWithProviders(<AccountSecurityPage />)

    await userEvent.click(await screen.findByRole('button', { name: "Ajouter une clé d'accès" }))
    const dialog = await screen.findByRole('dialog', { name: "Ajouter une clé d'accès" })
    await userEvent.type(within(dialog).getByLabelText('Mot de passe actuel'), PASSWORD)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Continuer' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      "L'ajout de la clé d'accès n'a pas abouti. Réessayez.",
    )
    expect(sent['POST /api/account/passkeys/verify']).toBeUndefined()
  })

  it('supprime une clé après confirmation', async () => {
    const { sent } = mockAuthApi({
      ...LOCAL_READS,
      'DELETE /api/account/passkeys/k1': { status: 204 },
    })
    const dialog = await openDialog(
      "Supprimer la clé d'accès Ordinateur portable",
      "Supprimer cette clé d'accès ?",
      'alertdialog',
    )
    await userEvent.type(within(dialog).getByLabelText('Mot de passe actuel'), PASSWORD)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }))

    expect(await screen.findByText("Clé d'accès supprimée.")).toBeInTheDocument()
    expect(sent['DELETE /api/account/passkeys/k1']).toEqual([{ currentPassword: PASSWORD }])
  })

  it('annonce un 409 à la suppression', async () => {
    mockAuthApi({ ...LOCAL_READS, 'DELETE /api/account/passkeys/k1': { status: 409 } })
    const dialog = await openDialog(
      "Supprimer la clé d'accès Ordinateur portable",
      "Supprimer cette clé d'accès ?",
      'alertdialog',
    )
    await userEvent.type(within(dialog).getByLabelText('Mot de passe actuel'), PASSWORD)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      "C'est votre seule seconde vérification : elle ne peut pas être supprimée.",
    )
  })
})
