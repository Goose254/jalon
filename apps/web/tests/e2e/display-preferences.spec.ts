import { type Page } from '@playwright/test'

import { mockAccountApi, type AccountApi } from '@tests/e2e/support/accountApi'
import { installAdminApi } from '@tests/e2e/support/adminApi'
import { mockAuthApi } from '@tests/e2e/support/authApi'
import { snap } from '@tests/e2e/support/evidence'
import { installNotificationsApi } from '@tests/e2e/support/notificationsApi'
import { installOverviewApi, installReportsApi } from '@tests/e2e/support/overviewApi'
import { OPEN_PAGE } from '@tests/e2e/support/pageEditor'
import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens, installTicketScreens } from '@tests/e2e/support/ticketsApi'

const PAGE = '/compte/preferences'

const scale = (page: Page, name: string): Promise<string> =>
  page.evaluate(
    (variable: string) => document.documentElement.style.getPropertyValue(variable),
    name,
  )

const bodySize = (page: Page): Promise<number> =>
  page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize))

/** Éléments dont le texte dépasse leur boîte ou qui sortent de la fenêtre à l'horizontale. */
const clipped = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const out: string[] = []
    const width: number = document.documentElement.clientWidth
    for (const node of document.querySelectorAll<HTMLElement>('body *')) {
      const style = getComputedStyle(node)
      if (node.closest('.jl-sr-only, caption') !== null) {
        continue
      }
      if (node.children.length === 0 && (node.textContent ?? '').trim() !== '') {
        const clips = style.overflow === 'hidden' && style.textOverflow !== 'ellipsis'
        if (clips && node.scrollWidth > node.clientWidth + 1 && node.clientWidth > 0) {
          out.push(`${node.tagName}.${String(node.className).slice(0, 40)}`)
        }
      }
    }
    if (document.documentElement.scrollWidth > width) {
      out.push('PAGE-OVERFLOW')
    }

    return out
  })

/** Pose le choix d'affichage dans le stockage local avant tout script de la page, comme après une visite précédente. */
const seedDisplay = async (page: Page, fontScale: string, density: string): Promise<void> => {
  await page.addInitScript(
    ([fontScale, density]: [string, string]) => {
      const text = { small: 0.9, normal: 1, large: 1.1, xlarge: 1.25 }[fontScale as 'small']
      const space = { compact: 0.8, normal: 1, airy: 1.25 }[density as 'compact']
      window.localStorage.setItem(
        'jalon-display',
        JSON.stringify({ fontScale, density, text, space }),
      )
    },
    [fontScale, density] as [string, string],
  )
}

test.describe('taille du texte et densité', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test("se choisissent dans les préférences, valent aussitôt, sont enregistrées sur le compte et à l'ouverture", async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)
    await expect(page.getByLabel('Taille du texte')).toHaveValue('normal')
    const before: number = (await page.getByLabel('Thème').boundingBox())!.height
    await snap(page, 'item4-preferences-normal')

    await page.getByLabel('Taille du texte').selectOption('xlarge')
    await page.getByLabel('Densité').selectOption('airy')

    expect(await scale(page, '--jl-text-scale')).toBe('1.25')
    expect(await scale(page, '--jl-space-scale')).toBe('1.25')
    expect((await page.getByLabel('Thème').boundingBox())!.height).toBeGreaterThan(before)
    await expect
      .poll(() => api.sent['PATCH /account/preferences'])
      .toEqual([{ fontScale: 'xlarge' }, { density: 'airy' }])
    await snap(page, 'item4-preferences-xlarge-airy')

    await page.reload()
    expect(await scale(page, '--jl-text-scale')).toBe('1.25')
    await expect(page.getByLabel('Taille du texte')).toHaveValue('xlarge')
  })

  test('le choix local est posé avant le premier affichage, sans session', async ({ page }) => {
    await seedDisplay(page, 'small', 'compact')
    await page.route('**/api/auth/me', (route) => route.fulfill({ status: 401, body: '{}' }))
    await page.goto('/connexion')

    expect(await scale(page, '--jl-text-scale')).toBe('0.9')
    expect(await scale(page, '--jl-space-scale')).toBe('0.8')
  })

  test('la palette règle le thème, la taille et la densité sur le compte', async ({ page }) => {
    await installTicketScreens(page)
    await installNotificationsApi(page)
    await installOverviewApi(page)
    const api: AccountApi = await mockAccountApi(page)
    await page.goto('/accueil')
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeVisible()

    await page.keyboard.press('Control+k')
    await page.getByRole('combobox', { name: /Aller à un projet/ }).fill('Agrandir le texte')
    await page.keyboard.press('Enter')
    await expect
      .poll(() => api.sent['PATCH /account/preferences'])
      .toEqual([{ fontScale: 'large' }])
    expect(await scale(page, '--jl-text-scale')).toBe('1.1')

    await page.keyboard.press('Control+k')
    await page.getByRole('combobox', { name: /Aller à un projet/ }).fill('Basculer le thème')
    await page.keyboard.press('Enter')
    await expect
      .poll(() => api.sent['PATCH /account/preferences'])
      .toEqual([{ fontScale: 'large' }, { theme: 'dark' }])
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'dark')
  })

  test("l'interrupteur des raccourcis est une préférence du compte", async ({ page }) => {
    await installTicketScreens(page)
    await installNotificationsApi(page)
    await installOverviewApi(page)
    const api: AccountApi = await mockAccountApi(page)
    await page.goto('/accueil')
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeVisible()

    await page.keyboard.press('?')
    await page
      .getByRole('dialog', { name: 'Raccourcis clavier' })
      .getByRole('switch')
      .uncheck({ force: true })

    await expect
      .poll(() => api.sent['PATCH /account/preferences'])
      .toEqual([{ shortcutsEnabled: false }])
  })
})

const EXTREMES: [string, string, string, number][] = [
  ['grand-aere', 'xlarge', 'airy', 1280],
  ['petit-compact', 'small', 'compact', 1920],
]

for (const [name, fontScale, density, width] of EXTREMES) {
  test.describe(`écrans aux extrêmes : ${name} à ${width} px`, () => {
    test.use({ viewport: { width, height: 1000 } })

    const screens: [string, (page: Page) => Promise<void>, string][] = [
      [
        'tickets',
        async (page) => void (await installPlanningScreens(page)),
        `/projets/${PROJECT_IDS.alpha}/tickets`,
      ],
      [
        'ticket',
        async (page) => void (await installTicketScreens(page)),
        `/projets/${PROJECT_IDS.alpha}/tickets/1`,
      ],
      [
        'tableau',
        async (page) => void (await installBoardScreens(page, { sprints: true })),
        `/projets/${PROJECT_IDS.alpha}/tableau`,
      ],
      [
        'backlog',
        async (page) => void (await installBoardScreens(page, { sprints: true })),
        `/projets/${PROJECT_IDS.alpha}/backlog`,
      ],
      [
        'rapports',
        async (page) => {
          await installTicketScreens(page)
          await installReportsApi(page)
        },
        `/projets/${PROJECT_IDS.alpha}/rapports`,
      ],
      ['connexion', async (page) => void (await mockAuthApi(page)), '/connexion'],
      ['compte', async (page) => void (await mockAccountApi(page)), '/compte/preferences'],
      [
        'administration',
        async (page) => void (await installAdminApi(page)),
        '/administration/utilisateurs',
      ],
      ['editeur', async (page) => void (await installSpacesApi(page)), OPEN_PAGE],
      [
        'accueil',
        async (page) => {
          await installTicketScreens(page)
          await installNotificationsApi(page)
          await installOverviewApi(page)
        },
        '/accueil',
      ],
    ]

    for (const [screen, install, path] of screens) {
      test(`${screen} reste lisible`, async ({ page }) => {
        await seedDisplay(page, fontScale, density)
        await install(page)
        await page.goto(path)
        await expect(page.getByRole('heading').first()).toBeVisible()
        await page.waitForTimeout(300)

        expect(await scale(page, '--jl-text-scale')).not.toBe('')
        expect(await clipped(page)).toEqual([])
        await snap(page, `item4-${name}-${screen}`)
      })
    }

    test('le texte courant suit la taille choisie', async ({ page }) => {
      await installPlanningScreens(page)
      await seedDisplay(page, fontScale, density)
      await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)
      await expect(page.getByRole('heading').first()).toBeVisible()
      const body: number = await bodySize(page)

      expect(body).toBeCloseTo(15 * (fontScale === 'xlarge' ? 1.25 : 0.9), 0)
    })
  })
}
