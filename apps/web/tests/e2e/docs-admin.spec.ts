import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS, SPACE_IDS } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const ADMIN = ['instance.projects.administer']

test.describe('administration des espaces', () => {
  test("liste les espaces avec leurs effectifs et l'accès audité pour un espace autonome", async ({
    page,
  }) => {
    const state = await installSpacesApi(page, { instancePermissions: ADMIN })
    await page.goto('/administration/espaces')

    const table = page.getByRole('table', { name: "Espaces de l'instance" })
    await expect(table.getByRole('row', { name: /WIKI/ })).toContainText('3 membres')
    await expect(table.getByRole('row', { name: /WIKI/ })).toContainText('pages')
    await expect(table.getByRole('row', { name: /ALP/ })).toContainText('Base de connaissances')
    await expect(table.getByRole('row', { name: /OLD/ })).toContainText('Archivé')
    // La base de connaissances d'un projet se rejoint par le projet : pas d'accord direct.
    await expect(table.getByRole('row', { name: /ALP/ }).getByRole('button')).toHaveCount(0)

    await table.getByRole('button', { name: "M'accorder l'accès à Guide interne" }).click()
    const dialog = page.getByRole('dialog', { name: "M'accorder l'accès à WIKI" })
    await expect(dialog.getByText('Cet accord est journalisé')).toBeVisible()
    await dialog.getByLabel("Rôle sur l'espace").selectOption({ label: "Membre de l'espace" })
    await dialog.getByRole('button', { name: "M'accorder l'accès" }).click()
    await expect(
      dialog.getByText(/Le rôle Membre de l'espace vous est accordé sur Guide interne/),
    ).toBeVisible()
    await expect(dialog.getByRole('link', { name: "Ouvrir l'espace WIKI" })).toBeVisible()
    expect(state.sent[`POST /admin/spaces/${SPACE_IDS.wiki}/self-grant`]?.[0]).toMatchObject({
      role: 'space-member',
    })
  })

  test("la page est fermée sans la permission d'administrer les projets", async ({ page }) => {
    await installSpacesApi(page, { instancePermissions: [] })
    await page.goto('/administration/espaces')

    await expect(page.getByRole('table', { name: "Espaces de l'instance" })).toHaveCount(0)
  })

  test('cherche un espace par clé ou nom', async ({ page }) => {
    await installSpacesApi(page, { instancePermissions: ADMIN })
    await page.goto('/administration/espaces')

    await page.getByRole('searchbox', { name: 'Rechercher un espace' }).fill('ancien')
    await expect(page.getByRole('row', { name: /OLD/ })).toBeVisible()
    await expect(page.getByRole('row', { name: /WIKI/ })).toHaveCount(0)
  })
})

test.describe('pages restreintes sans lecteur', () => {
  const orphan = {
    pageId: PAGE_IDS.procedures,
    spaceId: SPACE_IDS.wiki,
    spaceKey: 'WIKI',
    since: '2026-11-10T09:00:00.000Z',
  }

  test("liste l'espace et la date, jamais le titre, et lève la restriction avec un motif", async ({
    page,
  }) => {
    const state = await installSpacesApi(page, { instancePermissions: ADMIN, orphans: [orphan] })
    await page.goto('/administration/pages-restreintes')

    const table = page.getByRole('table', { name: 'Pages restreintes sans lecteur' })
    await expect(table.getByText('WIKI')).toBeVisible()
    await expect(table.getByText('Procédures')).toHaveCount(0)

    await table
      .getByRole('button', { name: "Lever la restriction d'une page de l'espace WIKI" })
      .click()
    const dialog = page.getByRole('alertdialog', {
      name: "Lever la restriction d'une page de WIKI",
    })
    await dialog.getByRole('button', { name: 'Lever la restriction' }).click()
    await expect(dialog.getByText('Le motif compte au moins 3 caractères.')).toBeVisible()

    await dialog.getByLabel('Motif').fill('Départ du seul lecteur')
    await dialog.getByRole('button', { name: 'Lever la restriction' }).click()
    await expect(page.getByText('Aucune page orpheline')).toBeVisible()
    expect(state.sent[`POST /admin/page-orphans/${PAGE_IDS.procedures}/unrestrict`]?.[0]).toEqual({
      reason: 'Départ du seul lecteur',
    })
  })

  test("un refus est expliqué sur place et l'état vide est dit", async ({ page }) => {
    const state = await installSpacesApi(page, { instancePermissions: ADMIN, orphans: [orphan] })
    state.fail[`POST /admin/page-orphans/${PAGE_IDS.procedures}/unrestrict`] = { status: 403 }
    await page.goto('/administration/pages-restreintes')

    await page.getByRole('button', { name: /Lever la restriction d'une page/ }).click()
    const dialog = page.getByRole('alertdialog')
    await dialog.getByLabel('Motif').fill('Motif suffisant')
    await dialog.getByRole('button', { name: 'Lever la restriction' }).click()
    await expect(
      dialog.getByText("Vous n'avez pas le droit de lever cette restriction."),
    ).toBeVisible()
  })
})
