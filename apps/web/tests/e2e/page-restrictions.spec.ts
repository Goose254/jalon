import { type Locator, type Page } from '@playwright/test'

import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { ADA, PAGE_IDS } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const open = async (page: Page, pageId: string): Promise<Locator> => {
  await page.goto(`/espaces/WIKI/pages/${pageId}`)
  await page.getByRole('button', { name: 'Actions sur la page' }).click()
  await page.getByRole('menuitem', { name: 'Restrictions' }).click()

  return page.getByRole('dialog', { name: 'Restrictions de la page' })
}

test.describe('restrictions de la page', () => {
  test('dit en une phrase ce que la liste implique, pour voir et pour modifier', async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    state.restrictions[PAGE_IDS.home] = { view: [ADA.id], edit: ['g1'] }
    state.pages.find((p) => p.id === PAGE_IDS.home)!.viewRestricted = true
    const dialog = await open(page, PAGE_IDS.home)

    await expect(dialog.getByRole('heading', { name: 'Qui peut voir la page' })).toBeVisible()
    await expect(
      dialog.getByText(
        "Seules ces personnes verront cette page et ses sous-pages ; un administrateur de l'instance ne la verra pas non plus.",
      ),
    ).toBeVisible()
    await expect(dialog.getByRole('heading', { name: 'Qui peut modifier la page' })).toBeVisible()
    await expect(
      dialog.getByText(/Seules ces personnes pourront modifier cette page/),
    ).toBeVisible()
    await expect(dialog.getByText('Ada Admin')).toBeVisible()
    await expect(dialog.getByText('Équipe design')).toBeVisible()
  })

  test("nomme la restriction héritée d'un ancêtre avec un lien", async ({ page }) => {
    await installSpacesApi(page)
    const dialog = await open(page, PAGE_IDS.procedures)

    // « Procédures » hérite d'« Accueil » dans le faux serveur seulement si le parent est restreint.
    await expect(
      dialog.getByText('Aucune restriction de modification', { exact: false }),
    ).toBeVisible()
  })

  test("l'héritage est nommé avec le lien vers la page ancêtre", async ({ page }) => {
    const state = await installSpacesApi(page)
    state.pages.find((p) => p.id === PAGE_IDS.home)!.viewRestricted = true
    const dialog = await open(page, PAGE_IDS.start)

    await expect(dialog.getByText('La lecture est déjà restreinte par :')).toBeVisible()
    await expect(dialog.getByRole('link', { name: 'Accueil' })).toHaveAttribute(
      'href',
      `/espaces/WIKI/pages/${PAGE_IDS.home}`,
    )
  })

  test('marque un compte inactif, retire une personne et lève la restriction', async ({ page }) => {
    const state = await installSpacesApi(page)
    state.restrictions[PAGE_IDS.home] = { view: [ADA.id, 'inactive'], edit: null }
    state.pages.find((p) => p.id === PAGE_IDS.home)!.viewRestricted = true
    const dialog = await open(page, PAGE_IDS.home)

    await expect(dialog.getByText('Inactif')).toBeVisible()
    await dialog.getByRole('button', { name: /Retirer Personne 2 de la liste/ }).click()
    await expect
      .poll(() => state.sent[`PUT /pages/${PAGE_IDS.home}/restrictions/view`]?.[0])
      .toEqual({ principals: [{ type: 'user', id: ADA.id }] })

    await dialog.getByRole('button', { name: 'Lever la restriction de lecture' }).click()
    await expect.poll(() => state.restrictions[PAGE_IDS.home]!.view).toBeNull()
  })

  test("ajoute parmi les membres de l'espace seulement", async ({ page }) => {
    const state = await installSpacesApi(page)
    const dialog = await open(page, PAGE_IDS.home)

    const picker = dialog.getByLabel('Ajouter une personne ou un groupe').first()
    await picker.fill('sam')
    await expect(page.getByRole('option', { name: /Sam Durand/ })).toBeVisible()
    // Le compte inactif de l'espace n'est pas proposé.
    await picker.fill('lou')
    await expect(page.getByRole('option', { name: /Lou Ancien/ })).toHaveCount(0)
    await picker.fill('sam')
    await page.getByRole('option', { name: /Sam Durand/ }).click()
    await dialog.getByRole('button', { name: 'Ajouter' }).first().click()
    await expect
      .poll(() => state.sent[`PUT /pages/${PAGE_IDS.home}/restrictions/view`]?.length ?? 0)
      .toBe(1)
  })

  test("l'exclusion de soi-même et la liste vide sont expliquées", async ({ page }) => {
    const state = await installSpacesApi(page)
    state.restrictions[PAGE_IDS.home] = { view: [ADA.id], edit: null }
    state.pages.find((p) => p.id === PAGE_IDS.home)!.viewRestricted = true
    const dialog = await open(page, PAGE_IDS.home)

    state.fail[`PUT /pages/${PAGE_IDS.home}/restrictions/view`] = {
      status: 409,
      reason: 'restriction_lockout',
    }
    await dialog.getByRole('button', { name: /Retirer Ada Admin de la liste/ }).click()
    await expect(dialog.getByText(/vous exclurait vous-même/)).toBeVisible()

    state.fail[`PUT /pages/${PAGE_IDS.home}/restrictions/view`] = {
      status: 409,
      reason: 'restriction_empty',
    }
    await dialog.getByRole('button', { name: /Retirer Ada Admin de la liste/ }).click()
    await expect(dialog.getByText(/doit désigner au moins une personne ou un groupe/)).toBeVisible()
  })
})
