import { type Page } from '@playwright/test'

import { mockAccountApi } from '@tests/e2e/support/accountApi'
import { expect, test } from '@tests/e2e/support/test'

const SECTIONS: [string, string, string][] = [
  ['Profil', '/compte/profil', 'Identité'],
  ['Sécurité', '/compte/securite', 'Mot de passe'],
  ['Notifications', '/compte/notifications', 'Résumé quotidien'],
  ['Préférences', '/compte/preferences', 'Dates et heures'],
]

const nav = (page: Page) => page.getByRole('navigation', { name: 'Sections du compte' })

test.describe('espace « Mon compte »', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test("navigue entre les quatre sections, la courante marquée, avec fil d'Ariane et titre du document", async ({
    page,
  }) => {
    await mockAccountApi(page)
    await page.goto('/compte/profil')

    await expect(page.getByRole('heading', { name: 'Mon compte', level: 1 })).toBeVisible()
    await expect(nav(page).getByRole('link')).toHaveText([
      'Profil',
      'Sécurité',
      'Notifications',
      'Préférences',
    ])
    for (const [label, path, heading] of SECTIONS) {
      await nav(page).getByRole('link', { name: label }).click()
      await expect(page).toHaveURL(new RegExp(`${path}$`))
      await expect(nav(page).getByRole('link', { name: label })).toHaveAttribute(
        'aria-current',
        'page',
      )
      await expect(page.getByRole('heading', { name: heading, level: 2 }).first()).toBeVisible()
      const crumbs = page.getByRole('navigation', { name: "Fil d'Ariane" })
      await expect(crumbs.getByText('Mon compte')).toBeVisible()
      await expect(crumbs.getByText(label, { exact: true })).toHaveAttribute('aria-current', 'page')
      await expect(page).toHaveTitle(`${label} - Mon compte - Jalon`)
    }
  })

  test("l'adresse nue ouvre le profil, et la sécurité garde son adresse d'avant la zone", async ({
    page,
  }) => {
    await mockAccountApi(page)

    await page.goto('/compte')
    await expect(page).toHaveURL(/\/compte\/profil$/)
    await expect(nav(page).getByRole('link', { name: 'Profil' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    await page.goto('/compte/securite')
    await expect(page).toHaveURL(/\/compte\/securite$/)
    await expect(page.getByRole('button', { name: 'Modifier le mot de passe' })).toBeVisible()
  })

  test('le menu de la barre du haut montre le nom et le courriel, et mène au profil', async ({
    page,
  }) => {
    await mockAccountApi(page)
    await page.goto('/compte/securite')

    await page.getByRole('button', { name: /Camille Laurent/ }).click()
    await expect(page.getByText('camille.laurent@example.com').first()).toBeVisible()
    await page.getByRole('menuitem', { name: 'Mon profil' }).click()

    await expect(page).toHaveURL(/\/compte\/profil$/)
    await expect(page.getByLabel('Prénom')).toHaveValue('Camille')
  })

  test('chaque page tient à 1280 px sans défilement horizontal', async ({ page }) => {
    await mockAccountApi(page)
    for (const [, path] of SECTIONS) {
      await page.goto(path)
      await expect(nav(page)).toBeVisible()
      const overflow: boolean = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      )
      expect(overflow, path).toBe(false)
    }
  })
})

test.describe('espace « Mon compte » sur téléphone', () => {
  test.use({ viewport: { width: 390, height: 800 } })

  test('la navigation passe au-dessus du contenu : une seule colonne', async ({ page }) => {
    await mockAccountApi(page)
    for (const [, path] of SECTIONS) {
      await page.goto(path)
      await expect(nav(page)).toBeVisible()
      const columns: number = await page.evaluate(
        (selector: string) =>
          getComputedStyle(
            document.querySelector(selector)!.parentElement!,
          ).gridTemplateColumns.split(' ').length,
        'nav[aria-label="Sections du compte"]',
      )
      expect(columns, path).toBe(1)
      const navBox = await nav(page).boundingBox()
      const bodyBox = await page.getByRole('heading', { level: 2 }).first().boundingBox()
      expect(navBox!.y, path).toBeLessThan(bodyBox!.y)
    }
  })
})
