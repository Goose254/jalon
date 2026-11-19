import { type Page } from '@playwright/test'

import { installGitlabApi, GITLAB_IDS } from '@tests/e2e/support/gitlabApi'
import { installProjectsApi } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'

const PATH = '/administration/integrations'
const API = '/admin/integrations/gitlab/connections'

const open = async (page: Page, permissions: string[] = ['instance.integrations.manage']) => {
  await installProjectsApi(page, { instancePermissions: permissions })
  const state = await installGitlabApi(page)
  await page.goto(PATH)

  return state
}

test.describe('administration des intégrations', () => {
  test("l'entrée de navigation et la page exigent la permission d'instance", async ({ page }) => {
    await open(page, ['instance.projects.create'])

    await expect(page).not.toHaveURL(/administration\/integrations/)
    await expect(page.getByRole('link', { name: 'Intégrations' })).toHaveCount(0)
  })

  test("avec la permission, l'entrée mène à la liste des connexions", async ({ page }) => {
    await installProjectsApi(page, { instancePermissions: ['instance.integrations.manage'] })
    await installGitlabApi(page)
    await page.goto('/projets')

    await page.getByRole('link', { name: 'Intégrations' }).click()

    await expect(page.getByRole('heading', { level: 1, name: 'Intégrations' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Connexions GitLab' })).toBeVisible()
  })

  test('liste le jeton masqué avec ses quatre derniers caractères et signale son expiration', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await open(page)

    const table = page.getByRole('table', { name: 'Connexions GitLab' })
    const team = table.getByRole('row', { name: /GitLab de l'équipe/ })
    await expect(team).toContainText('https://gitlab.example.com')
    await expect(team).toContainText('Robot Jalon')
    await expect(team).toContainText('x4Kq')
    await expect(team).toContainText('2 projets')
    await expect(team.getByText(/Expire dans \d+ jours/)).toBeVisible()
    await expect(team.getByText('Jeton se terminant par')).toHaveCount(1)

    const partner = table.getByRole('row', { name: /GitLab partenaire/ })
    await expect(partner.getByText('Expiré', { exact: true })).toBeVisible()
    await expect(partner).toContainText('m9Zt')
    expect(
      await table.evaluate(
        (element) => element.parentElement!.scrollWidth <= element.parentElement!.clientWidth,
      ),
    ).toBe(true)
  })

  test("crée une connexion : le jeton part dans le corps et n'est plus dans la page", async ({
    page,
  }) => {
    const state = await open(page)

    await page.getByRole('button', { name: 'Ajouter une connexion' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter une connexion GitLab' })
    await expect(
      dialog.getByText(/Maintainer ou Owner sur ces dépôts.*Portée requise : api.*robot/),
    ).toBeVisible()
    await dialog.getByLabel('Nom de la connexion').fill('GitLab des sous-traitants')
    await dialog.getByLabel('Adresse de GitLab').fill('https://git.sous-traitants.example.com')
    await dialog.getByLabel("Jeton d'accès").fill('glpat-secret-token-0042')
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()

    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('row', { name: /GitLab des sous-traitants/ })).toContainText('0042')
    expect(state.sent[`POST ${API}`]?.at(-1)).toEqual({
      name: 'GitLab des sous-traitants',
      baseUrl: 'https://git.sous-traitants.example.com',
      token: 'glpat-secret-token-0042',
    })
    expect(await page.content()).not.toContain('glpat-secret-token')
    expect(page.url()).not.toContain('glpat')
  })

  const refusals: [string, string, string, string, RegExp][] = [
    [
      'adresse en http',
      'http://gitlab.example.com',
      'glpat-valid-token-1',
      'Adresse de GitLab',
      /doit commencer par https/,
    ],
    [
      'adresse invalide',
      'ftp://example.com',
      'glpat-valid-token-1',
      'Adresse de GitLab',
      /instance GitLab, en http ou https/,
    ],
    [
      'réseau interne',
      'https://10.0.0.5',
      'glpat-valid-token-1',
      'Adresse de GitLab',
      /réseau interne/,
    ],
    [
      'GitLab injoignable',
      'https://down.example.com',
      'glpat-valid-token-1',
      'Adresse de GitLab',
      /n'est pas joignable/,
    ],
    [
      'portée absente',
      'https://gitlab.example.com',
      'noscope-token',
      "Jeton d'accès",
      /n'a pas la portée api/,
    ],
    [
      'jeton refusé',
      'https://gitlab.example.com',
      'rejected-token',
      "Jeton d'accès",
      /a refusé le jeton/,
    ],
  ]
  for (const [name, address, token, field, message] of refusals) {
    test(`explique le refus « ${name} » près du champ, sans reprendre le jeton`, async ({
      page,
    }) => {
      await open(page)
      await page.getByRole('button', { name: 'Ajouter une connexion' }).click()
      const dialog = page.getByRole('dialog', { name: 'Ajouter une connexion GitLab' })
      await dialog.getByLabel('Nom de la connexion').fill('Essai')
      await dialog.getByLabel('Adresse de GitLab').fill(address)
      await dialog.getByLabel("Jeton d'accès").fill(token)
      await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()

      await expect(dialog.getByText(message)).toBeVisible()
      await expect(dialog).toContainText(field === "Jeton d'accès" ? 'effacé du champ' : '')
      await expect(dialog.getByLabel("Jeton d'accès")).toHaveValue('')
      expect(await page.content()).not.toContain(token)
    })
  }

  test('refuse les champs vides avant tout envoi', async ({ page }) => {
    const state = await open(page)
    await page.getByRole('button', { name: 'Ajouter une connexion' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter une connexion GitLab' })

    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog.getByText('Donnez un nom à la connexion.')).toBeVisible()
    await dialog.getByLabel('Nom de la connexion').fill('Essai')
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog.getByText("Saisissez l'adresse de GitLab.")).toBeVisible()
    await dialog.getByLabel('Adresse de GitLab').fill('https://gitlab.example.com')
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog.getByText(/Saisissez le jeton d'accès/)).toBeVisible()
    expect(state.sent[`POST ${API}`]).toBeUndefined()
  })

  test("modifie le nom sans jeton : le champ n'est pas prérempli et le jeton reste inchangé", async ({
    page,
  }) => {
    const state = await open(page)

    await page.getByRole('button', { name: "Modifier la connexion GitLab de l'équipe" }).click()
    const dialog = page.getByRole('dialog', { name: 'Modifier la connexion' })
    await expect(dialog.getByLabel("Jeton d'accès")).toHaveValue('')
    await expect(
      dialog.getByText(/Laissez vide pour garder le jeton actuel \(il se termine par x4Kq\)/),
    ).toBeVisible()
    await dialog.getByLabel('Nom de la connexion').fill('GitLab principal')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('row', { name: /GitLab principal/ })).toBeVisible()
    expect(state.sent[`PATCH ${API}/:id`]?.at(-1)).toEqual({ name: 'GitLab principal' })
  })

  test("remplace le jeton d'une connexion et refuse de changer l'adresse tant que des projets l'utilisent", async ({
    page,
  }) => {
    const state = await open(page)

    await page.getByRole('button', { name: "Modifier la connexion GitLab de l'équipe" }).click()
    const dialog = page.getByRole('dialog', { name: 'Modifier la connexion' })
    await dialog.getByLabel('Adresse de GitLab').fill('https://autre.example.com')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(
      dialog.getByText(/L'adresse ne peut pas changer tant que des projets sont liés/),
    ).toBeVisible()

    await dialog.getByLabel('Adresse de GitLab').fill('https://gitlab.example.com')
    await dialog.getByLabel("Jeton d'accès").fill('glpat-new-token-9999')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('row', { name: /GitLab de l'équipe/ })).toContainText('9999')
    expect(state.sent[`PATCH ${API}/:id`]?.at(-1)).toEqual({ token: 'glpat-new-token-9999' })
    expect(await page.content()).not.toContain('glpat-new-token')
  })

  test("supprime une connexion libre après confirmation, et explique le refus d'une connexion utilisée", async ({
    page,
  }) => {
    const state = await open(page)

    await page.getByRole('button', { name: "Supprimer la connexion GitLab de l'équipe" }).click()
    const used = page.getByRole('alertdialog', {
      name: "Supprimer la connexion « GitLab de l'équipe » ?",
    })
    await expect(used.getByText(/2 projets sont encore liés/)).toBeVisible()
    await used.getByRole('button', { name: 'Supprimer' }).click()
    await expect(
      used.getByText("Des projets sont encore liés à cette connexion. Déliez-les d'abord."),
    ).toBeVisible()
    await used.getByRole('button', { name: 'Annuler' }).click()

    await page.getByRole('button', { name: 'Supprimer la connexion GitLab partenaire' }).click()
    const free = page.getByRole('alertdialog', {
      name: 'Supprimer la connexion « GitLab partenaire » ?',
    })
    await expect(free.getByText(/Il reste valable sur GitLab/)).toBeVisible()
    await free.getByRole('button', { name: 'Supprimer' }).click()

    await expect(free).toHaveCount(0)
    await expect(page.getByRole('row', { name: /GitLab partenaire/ })).toHaveCount(0)
    expect(state.connections.map((c) => c.id)).toEqual([GITLAB_IDS.team])
  })

  test('montre un état vide sans connexion', async ({ page }) => {
    await installProjectsApi(page, { instancePermissions: ['instance.integrations.manage'] })
    await installGitlabApi(page, { connections: [] })
    await page.goto(PATH)

    await expect(page.getByText('Aucune connexion GitLab')).toBeVisible()
  })

  test('un refus 403 à la lecture est annoncé sans casser la page', async ({ page }) => {
    await installProjectsApi(page, { instancePermissions: ['instance.integrations.manage'] })
    await installGitlabApi(page, { failures: { [`GET ${API}`]: { status: 403 } } })
    await page.goto(PATH)

    await expect(page.getByText('Accès refusé')).toBeVisible()
  })
})
