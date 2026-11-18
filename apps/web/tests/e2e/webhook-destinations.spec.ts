import { type Page } from '@playwright/test'

import { installGitlabApi } from '@tests/e2e/support/gitlabApi'
import {
  installIntegrationsApi,
  type IntegrationsApiState,
} from '@tests/e2e/support/integrationsApi'
import { installProjectsApi } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'

const PATH = '/administration/integrations'
const API = '/admin/integrations/webhook-destinations'

const open = async (page: Page, over: Partial<IntegrationsApiState> = {}) => {
  const permissions = ['instance.integrations.manage']
  await installProjectsApi(page, { instancePermissions: permissions })
  await installGitlabApi(page)
  const state = await installIntegrationsApi(page, { instancePermissions: permissions, ...over })
  await page.goto(PATH)

  return state
}

const section = (page: Page) =>
  page.locator('section').filter({
    has: page.getByRole('heading', { level: 2, name: 'Destinations des webhooks' }),
  })

test.describe('destinations des webhooks', () => {
  test('la page garde les connexions GitLab et ajoute la liste des destinations autorisées', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await open(page)

    await expect(page.getByRole('heading', { level: 2, name: 'Connexions GitLab' })).toBeVisible()
    const table = section(page).getByRole('table', { name: 'Destinations autorisées des webhooks' })
    await expect(table.getByRole('row', { name: /hooks\.example\.com/ })).toContainText(
      '01/10/2026',
    )
    await expect(table.getByRole('row', { name: /\*\.chat\.example\.com/ })).toBeVisible()
    await expect(
      section(page).getByText(/ne peuvent appeler que les hôtes listés ici/),
    ).toBeVisible()
    expect(
      await table.evaluate(
        (element) => element.parentElement!.scrollWidth <= element.parentElement!.clientWidth,
      ),
    ).toBe(true)
  })

  test("ajoute un hôte : l'aide donne des exemples en example.com", async ({ page }) => {
    const state = await open(page)

    await section(page).getByRole('button', { name: 'Ajouter une destination' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter une destination' })
    await expect(dialog.getByText(/hooks\.example\.com:8443, \*\.example\.com/)).toBeVisible()

    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog.getByText('Saisissez un hôte.')).toBeVisible()
    expect(state.sent[`POST ${API}`]).toBeUndefined()

    await dialog.getByLabel('Hôte').fill('builds.example.com:8443')
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()

    await expect(dialog).toHaveCount(0)
    await expect(
      section(page).getByRole('row', { name: /builds\.example\.com:8443/ }),
    ).toBeVisible()
    expect(state.sent[`POST ${API}`]?.at(-1)).toEqual({ host: 'builds.example.com:8443' })
  })

  const refusals: [string, string, RegExp][] = [
    ['hôte invalide', '*.com', /Cet hôte est invalide/],
    ['réseau interne', '10.0.0.5', /réseau interne, que l'instance refuse/],
    ['doublon', 'hooks.example.com', /déjà dans la liste des destinations/],
  ]
  for (const [name, host, message] of refusals) {
    test(`explique le refus « ${name} » dans la boîte`, async ({ page }) => {
      await open(page)
      await section(page).getByRole('button', { name: 'Ajouter une destination' }).click()
      const dialog = page.getByRole('dialog', { name: 'Ajouter une destination' })
      await dialog.getByLabel('Hôte').fill(host)
      await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()

      await expect(dialog.getByText(message)).toBeVisible()
    })
  }

  test("un 403 s'explique", async ({ page }) => {
    const state = await open(page)
    state.failures[`POST ${API}`] = { status: 403 }
    await section(page).getByRole('button', { name: 'Ajouter une destination' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter une destination' })
    await dialog.getByLabel('Hôte').fill('a.example.com')
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()

    await expect(dialog.getByText(/pas ou plus le droit/)).toBeVisible()
  })

  test('le retrait annonce la désactivation des webhooks, puis donne leur nombre', async ({
    page,
  }) => {
    const state = await open(page)

    await section(page)
      .getByRole('button', { name: 'Retirer la destination hooks.example.com' })
      .click()
    const dialog = page.getByRole('alertdialog', { name: 'Retirer hooks.example.com ?' })
    await expect(
      dialog.getByText(/webhooks dont l'adresse pointe vers cet hôte seront désactivés/),
    ).toBeVisible()
    await dialog.getByRole('button', { name: 'Annuler' }).click()
    expect(state.calls[`DELETE ${API}/:id`]).toBeUndefined()

    await section(page)
      .getByRole('button', { name: 'Retirer la destination hooks.example.com' })
      .click()
    await dialog.getByRole('button', { name: 'Retirer la destination' }).click()
    await expect(
      dialog.getByText('Destination retirée. 2 webhooks ont été désactivés.'),
    ).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Retirer la destination' })).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Fermer' }).click()
    await expect(section(page).getByRole('row', { name: /hooks\.example\.com$/ })).toHaveCount(0)
  })

  test("la liste vide l'explique, une panne se réessaie", async ({ page }) => {
    const state = await open(page, { destinations: [] })
    await expect(section(page).getByText('Aucune destination autorisée')).toBeVisible()

    state.failures[`GET ${API}`] = { status: 500 }
    await page.reload()
    await expect(section(page).getByRole('button', { name: 'Réessayer' })).toBeVisible()
    delete state.failures[`GET ${API}`]
    await section(page).getByRole('button', { name: 'Réessayer' }).click()
    await expect(section(page).getByText('Aucune destination autorisée')).toBeVisible()
  })
})
