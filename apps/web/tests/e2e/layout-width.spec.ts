import { type Page } from '@playwright/test'

import { mockAccountApi } from '@tests/e2e/support/accountApi'
import { installAdminApi } from '@tests/e2e/support/adminApi'
import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens } from '@tests/e2e/support/ticketsApi'

const P = `/projets/${PROJECT_IDS.alpha}`

/** Bords gauche et droit du contenu de la zone principale. */
const edges = (page: Page): Promise<{ left: number; right: number }> =>
  page.evaluate(() => {
    const main = document.getElementById('contenu')!
    const style = getComputedStyle(main)
    const box = main.getBoundingClientRect()

    return {
      left: Math.round(box.left + parseFloat(style.paddingLeft)),
      right: Math.round(
        box.right - parseFloat(style.paddingRight) - (main.offsetWidth - main.clientWidth),
      ),
    }
  })

/** Largeur de la première boîte de la page : l'en-tête ou le contenu, jusqu'au bord. */
const pageBox = (page: Page): Promise<{ left: number; right: number }> =>
  page.evaluate(() => {
    const box = document.getElementById('contenu')!.firstElementChild!.getBoundingClientRect()

    return { left: Math.round(box.left), right: Math.round(box.right) }
  })

for (const width of [1440, 1920]) {
  test.describe(`pleine largeur à ${width} px`, () => {
    test.use({ viewport: { width, height: 1000 } })

    const screens: [string, (page: Page) => Promise<void>, string][] = [
      ['tickets', async (page) => void (await installPlanningScreens(page)), `${P}/tickets`],
      [
        'backlog',
        async (page) => void (await installBoardScreens(page, { sprints: true })),
        `${P}/backlog`,
      ],
      ['versions', async (page) => void (await installPlanningScreens(page)), `${P}/versions`],
      ['epics', async (page) => void (await installPlanningScreens(page)), `${P}/epics`],
      [
        'feuille de route',
        async (page) => void (await installPlanningScreens(page)),
        `${P}/feuille-de-route`,
      ],
      ['aperçu', async (page) => void (await installPlanningScreens(page)), `${P}/apercu`],
      [
        'paramètres',
        async (page) => void (await installPlanningScreens(page)),
        `${P}/parametres/membres`,
      ],
      ['liste des projets', async (page) => void (await installProjectsApi(page)), '/projets'],
      ['mes tickets', async (page) => void (await installPlanningScreens(page)), '/mes-tickets'],
      ['sécurité du compte', async (page) => void (await mockAccountApi(page)), '/compte/securite'],
      [
        'utilisateurs',
        async (page) => void (await installAdminApi(page)),
        '/administration/utilisateurs',
      ],
    ]

    for (const [name, install, path] of screens) {
      test(`${name} occupe les mêmes bords que le tableau`, async ({ page }) => {
        await installBoardScreens(page)
        await page.goto(`${P}/tableau`)
        await expect(page.getByRole('tab', { name: 'Tableau' })).toHaveAttribute(
          'aria-selected',
          'true',
        )
        const reference = await pageBox(page)
        expect(reference.right - reference.left).toBeGreaterThan(width - 248 - 100)

        await install(page)
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        expect(await pageBox(page)).toEqual(reference)
        expect((await edges(page)).right).toBe(reference.right)
      })
    }
  })
}
