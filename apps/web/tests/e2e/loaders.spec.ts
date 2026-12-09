import type { Page, Route } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installOverviewApi } from '@tests/e2e/support/overviewApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

const OVERVIEW = `/projets/${PROJECT_IDS.alpha}/apercu`
const TOKEN = 'E'.repeat(43)

test.use({ viewport: { width: 1280, height: 720 } })

/** Retient les requêtes visées sans jamais y répondre : l'écran reste en chargement. */
const hold = async (page: Page, url: string | ((url: URL) => boolean)): Promise<void> => {
  await page.route(url, (): void => undefined)
}

/** Flux d'activité d'un projet, quels que soient ses filtres. */
const isActivity = (url: URL): boolean => /^\/api\/projects\/[^/]+\/activity$/.test(url.pathname)

/** Une carte de la page : sa section, retrouvée par le titre qu'elle porte. */
const section = (page: Page, title: string) =>
  page.locator('section').filter({
    has: page.getByRole('heading', { level: 2, name: title, exact: true }),
  })

/** Nombre d'animations en cours dans un élément et ses descendants. */
const animationsIn = (page: Page, selector: string): Promise<number> =>
  page
    .locator(selector)
    .first()
    .evaluate((element: Element): number => element.getAnimations({ subtree: true }).length)

for (const theme of ['light', 'dark'] as const) {
  test.describe(`chargeurs de la marque, thème ${theme === 'light' ? 'clair' : 'sombre'}`, () => {
    test.use({ colorScheme: theme })

    test("une carte montre la mire, une page de l'application le piquet qui se plante", async ({
      page,
    }) => {
      await installTicketScreens(page)
      await installOverviewApi(page)
      await hold(page, isActivity)
      await page.goto(OVERVIEW)

      const card = section(page, 'Activité').getByRole('status')
      await expect(card).toContainText("Chargement de l'activité")
      await expect(card.locator('[data-loader="gauge"]')).toBeVisible()
      await expect(card).toHaveCSS('opacity', '1')
      expect(await animationsIn(page, '[data-loader="gauge"]')).toBeGreaterThan(0)
      await card.scrollIntoViewIfNeeded()
      await snap(page, `section-gauge-${theme}`)

      await hold(page, '**/api/home')
      await page.getByRole('link', { name: 'Accueil', exact: true }).click()

      const loader = page.locator('main [data-loading-state="page"]')
      await expect(loader.locator('[data-loader="plant"]')).toBeVisible()
      await expect(loader).toHaveAttribute('role', 'status')
      await expect(page.getByRole('navigation').first()).toBeVisible()
      await expect(loader).toHaveCSS('opacity', '1')
      await snap(page, `page-plant-${theme}`)
    })

    test('un bouton en chargement garde sa largeur et montre le piquet qui défile', async ({
      page,
    }) => {
      await installTicketScreens(page)
      await installOverviewApi(page)
      await page.route(isActivity, (route: Route) =>
        new URL(route.request().url()).searchParams.has('cursor') ? undefined : route.fallback(),
      )
      await page.goto(OVERVIEW)
      const more = section(page, 'Activité').getByRole('button', { name: 'Voir plus' })
      await more.scrollIntoViewIfNeeded()
      const before = await more.boundingBox()

      await more.click()

      await expect(more).toBeDisabled()
      await expect(more.locator('[data-loader="run"]')).toBeVisible()
      await expect(more.locator('.mantine-Button-loader')).toHaveCSS('opacity', '1')
      const during = await more.boundingBox()
      expect(during?.width).toBe(before?.width)
      expect(during?.height).toBe(before?.height)
      await snap(page, `button-run-${theme}`)
    })

    test('un bouton plein en chargement montre le piquet aux couleurs du texte du bouton', async ({
      page,
    }) => {
      await installTicketScreens(page)
      await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)
      await page.route(
        (url: URL): boolean => url.pathname === `/api/projects/${PROJECT_IDS.alpha}/issues`,
        (route: Route) => (route.request().method() === 'POST' ? undefined : route.fallback()),
      )
      await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
      const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
      await dialog.getByLabel('Titre (obligatoire)').fill('Ticket en cours de création')
      const submit = dialog.getByRole('button', { name: 'Créer le ticket' })
      // La boîte de dialogue entre en s'agrandissant : on mesure le bouton une fois ce mouvement fini.
      await dialog.evaluate((node: Element): Promise<unknown> =>
        Promise.all(
          node
            .getAnimations({ subtree: true })
            .concat(document.getAnimations())
            .map((animation: Animation): Promise<Animation> => animation.finished),
        ),
      )
      const before = await submit.boundingBox()

      await submit.click()

      await expect(submit).toBeDisabled()
      await expect(submit.locator('[data-loader="run"]')).toBeVisible()
      await expect(submit.locator('.mantine-Button-loader')).toHaveCSS('opacity', '1')
      expect((await submit.boundingBox())?.width).toBe(before?.width)
      await snap(page, `button-filled-run-${theme}`)
    })

    test("le premier chargement montre le logotype tant que la session n'a pas répondu", async ({
      page,
    }) => {
      await installTicketScreens(page)
      await installOverviewApi(page)
      await hold(page, '**/api/auth/me')
      await page.goto('/accueil')

      const loader = page.locator('[data-loading-state="screen"]')
      await expect(loader.locator('[data-loader="wordmark"]')).toBeVisible()
      await expect(loader.getByText('Chargement en cours')).toHaveClass('jl-sr-only')
      await expect(page.locator('main')).toHaveCount(0)
      await expect(loader).toHaveCSS('opacity', '1')
      await snap(page, `screen-wordmark-${theme}`)
    })

    test("l'installation montre le chemin de piquets pendant les vérifications", async ({
      page,
    }) => {
      await page.route('**/api/instance', (route: Route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ configured: false }),
        }),
      )
      await hold(page, '**/api/setup/state')
      await page.goto(`/installation#${TOKEN}`)

      const loader = page.locator('[data-loading-state="long"]')
      await expect(loader.locator('[data-loader="path"]')).toBeVisible()
      await expect(loader).toContainText('Vérification en cours')
      await expect(loader).toHaveCSS('opacity', '1')
      await snap(page, `long-path-${theme}`)
    })
  })
}

test.describe('mouvement réduit', () => {
  test.use({ reducedMotion: 'reduce' })

  test('chaque chargeur garde son image de repos, sans aucune animation', async ({ page }) => {
    await installTicketScreens(page)
    await installOverviewApi(page)
    await hold(page, isActivity)
    await page.goto(OVERVIEW)

    const card = section(page, 'Activité').getByRole('status')
    await expect(card.locator('[data-loader="gauge"]')).toBeVisible()
    // Le court délai d'apparition passé, plus rien ne bouge.
    await expect.poll(() => animationsIn(page, '[data-loading-state="section"]')).toBe(0)
    await snap(page, 'reduced-gauge')

    await hold(page, '**/api/home')
    await page.getByRole('link', { name: 'Accueil', exact: true }).click()
    await expect(page.locator('[data-loader="plant"]')).toBeVisible()
    await expect.poll(() => animationsIn(page, '[data-loading-state="page"]')).toBe(0)
  })
})
