import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { expect, test } from '@tests/e2e/support/test'

test.describe("documents : focus à la création et sélecteur d'icône", () => {
  test("une page créée s'ouvre avec le focus dans son titre ; le sélecteur garde le focus et le rend au bouton", async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto('/espaces/WIKI')

    await page.getByRole('button', { name: 'Nouvelle page' }).first().click()
    await page.getByLabel('Titre de la page').fill('Page neuve')
    // Entrée valide la boîte : un seul champ à une ligne, rien d'ouvert par-dessus.
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(/\/espaces\/WIKI\/pages\//)
    await expect(page.getByLabel('Titre de la page')).toBeFocused()

    await page.getByRole('button', { name: "Changer l'icône" }).click()
    const search = page.getByRole('textbox', { name: 'Chercher une icône' })
    await expect(search).toBeFocused()

    // L'éditeur qui prend le focus sous la fenêtre ne le garde pas.
    await page.getByRole('textbox', { name: 'Contenu de la page' }).evaluate((node) => node.focus())
    await expect(search).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: "Changer l'icône" })).toBeFocused()
  })
})
