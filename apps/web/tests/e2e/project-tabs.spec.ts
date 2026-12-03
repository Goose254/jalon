import { type Locator, type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installReportsApi } from '@tests/e2e/support/overviewApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens, PLANNER_PERMISSIONS } from '@tests/e2e/support/ticketsApi'

const ALL_KEYS: string[] = [
  ...PLANNER_PERMISSIONS,
  'project.workflow.manage',
  'project.fields.manage',
]
const BASE = `/projets/${PROJECT_IDS.alpha}`

const overflow = (list: Locator): Promise<number> =>
  list.evaluate((element) => {
    const bar = element.parentElement!

    return Math.max(bar.scrollWidth - bar.clientWidth, element.scrollWidth - element.clientWidth)
  })

const marker = (page: Page): Locator => page.getByRole('tablist').locator('> span[aria-hidden]')

/** Écart horizontal entre le repère et l'onglet actif, une fois la transition posée. */
const markerGap = async (page: Page): Promise<number> => {
  const tab = (await page.getByRole('tab', { selected: true }).boundingBox())!
  const line = (await marker(page).boundingBox())!

  return Math.abs(line.x - tab.x) + Math.abs(line.width - tab.width)
}

test.describe('onglets du projet à 1280 px', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('tiennent sans défiler, avec le seul onglet Paramètres pour les réglages', async ({
    page,
  }) => {
    await installPlanningScreens(page, ALL_KEYS)
    await page.goto(`${BASE}/tickets`)

    const list = page.getByRole('tablist')
    await expect(page.getByRole('tab')).toHaveCount(7)
    for (const name of [
      'Tickets',
      'Tableau',
      'Backlog',
      'Planification',
      'Documents',
      'Aperçu',
      'Paramètres',
    ]) {
      await expect(page.getByRole('tab', { name })).toBeVisible()
    }
    await expect(page.getByRole('button', { name: 'Plus', exact: true })).toHaveCount(0)
    expect(await overflow(list)).toBeLessThanOrEqual(0)
    const pageOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(pageOverflow).toBeLessThanOrEqual(0)
  })

  test("le repère glisse sous l'onglet choisi et ne bouge pas au redimensionnement", async ({
    page,
  }) => {
    await installPlanningScreens(page, ALL_KEYS)
    await page.goto(`${BASE}/tickets`)
    await expect(marker(page)).toHaveCSS('opacity', '1')
    expect(await markerGap(page)).toBeLessThan(2)

    const start = (await marker(page).boundingBox())!
    await page.getByRole('tab', { name: 'Planification' }).click()
    // Pendant la transition, le repère n'est ni à son point de départ ni à son arrivée.
    const frames: number[] = []
    for (let step = 0; step < 6; step += 1) {
      frames.push((await marker(page).boundingBox())!.x)
      await page.waitForTimeout(25)
    }
    expect(frames.some((x) => x > start.x + 1 && x < Math.max(...frames))).toBe(true)
    await page.waitForTimeout(400)
    expect(await markerGap(page)).toBeLessThan(2)

    await page.setViewportSize({ width: 1400, height: 800 })
    // Un redimensionnement replace le repère sans le faire voyager.
    await expect.poll(() => markerGap(page)).toBeLessThan(2)
  })

  test('le repère se place sans transition sous prefers-reduced-motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await installPlanningScreens(page, ALL_KEYS)
    await page.goto(`${BASE}/tickets`)

    await page.getByRole('tab', { name: 'Planification' }).click()
    await expect(page.getByRole('tab', { name: 'Planification' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(marker(page)).toHaveCSS('transition-duration', '0s')
    expect(await markerGap(page)).toBeLessThan(2)
  })

  test('les flèches parcourent les onglets sans que la barre défile', async ({ page }) => {
    await installPlanningScreens(page, ALL_KEYS)
    await page.goto(`${BASE}/tickets`)

    await page.getByRole('tab', { name: 'Tickets' }).focus()
    for (let step = 0; step < 6; step += 1) {
      await page.keyboard.press('ArrowRight')
    }
    await expect(page.getByRole('tab', { name: 'Paramètres' })).toBeFocused()
    await expect(page).toHaveURL(/\/parametres\/(general|membres)/)
    expect(await overflow(page.getByRole('tablist'))).toBeLessThanOrEqual(0)
  })
})

test.describe('onglets du projet avec les rapports, à 1280 px', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('Aperçu et Paramètres restent visibles : aucun onglet dans « Plus »', async ({ page }) => {
    await installPlanningScreens(page, ALL_KEYS)
    await installReportsApi(page)
    await page.goto(`${BASE}/tickets`)

    await expect(page.getByRole('tab', { name: 'Rapports' })).toBeVisible()
    await expect(page.getByRole('tab')).toHaveCount(8)
    await expect(page.getByRole('tab', { name: 'Aperçu' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Paramètres' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Plus', exact: true })).toHaveCount(0)
    await snap(page, 'item5-tabs-1280')
  })

  test('les adresses des versions, des epics et de la feuille de route restent valables', async ({
    page,
  }) => {
    await installPlanningScreens(page, ALL_KEYS)
    for (const [path, name] of [
      ['versions', 'Versions'],
      ['epics', 'Epics'],
      ['feuille-de-route', 'Feuille de route'],
    ]) {
      await page.goto(`${BASE}/${path}`)

      await expect(page.getByRole('tab', { name: 'Planification' })).toHaveAttribute(
        'aria-selected',
        'true',
      )
      await expect(page.getByRole('radio', { name })).toBeChecked()
    }
  })
})

test.describe('onglets du projet dans une fenêtre étroite', () => {
  test.use({ viewport: { width: 900, height: 800 } })

  test('passent en menu « Plus » au clavier, sans défilement', async ({ page }) => {
    await installPlanningScreens(page, ALL_KEYS)
    await page.goto(`${BASE}/tickets`)

    const more = page.getByRole('button', { name: 'Plus', exact: true })
    await expect(more).toBeVisible()
    expect(await page.getByRole('tab').count()).toBeLessThan(9)
    expect(await overflow(page.getByRole('tablist'))).toBeLessThanOrEqual(0)

    await more.focus()
    await page.keyboard.press('Enter')
    const items = page.getByRole('menuitem')
    await expect(items.first()).toBeVisible()
    // Mantine place le focus sur le menu juste après son ouverture.
    await page.waitForTimeout(150)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page).not.toHaveURL(/\/tickets$/)
    // L'onglet choisi est annoncé comme actif : dans la barre s'il y trouve place, sinon dans « Plus ».
    await expect
      .poll(
        async () =>
          (await page.getByRole('tab', { selected: true }).count()) +
          (await page.locator('[role="menuitem"][aria-current="page"]').count()),
      )
      .toBe(1)
  })
})

test.describe('zone des paramètres', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test("montre à chacun les sections qu'il peut ouvrir", async ({ page }) => {
    await installPlanningScreens(page, ALL_KEYS)
    await page.goto(`${BASE}/parametres`)

    await expect(page).toHaveURL(`${BASE}/parametres/general`)
    const nav = page.getByRole('navigation', { name: 'Sections des paramètres' })
    await expect(nav.getByRole('link')).toHaveText([
      'Général',
      'Membres',
      'Workflow',
      'Champs',
      'GitLab',
    ])
    await expect(nav.getByRole('link', { name: 'Général' })).toHaveAttribute('aria-current', 'page')
    await nav.getByRole('link', { name: 'Workflow' }).click()
    await expect(page).toHaveURL(`${BASE}/parametres/workflow`)
    await expect(nav.getByRole('link', { name: 'Workflow' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  test('ne laisse à un simple membre que la liste des membres', async ({ page }) => {
    await installPlanningScreens(page, ['project.read'])
    await page.goto(`${BASE}/parametres`)

    await expect(page).toHaveURL(`${BASE}/parametres/membres`)
    const nav = page.getByRole('navigation', { name: 'Sections des paramètres' })
    await expect(nav.getByRole('link')).toHaveText(['Membres'])
  })

  for (const [old, section] of [
    ['membres', 'membres'],
    ['workflow', 'workflow'],
    ['champs', 'champs'],
  ]) {
    test(`l'ancienne adresse /${old} renvoie vers les paramètres`, async ({ page }) => {
      await installPlanningScreens(page, ALL_KEYS)
      await page.goto(`${BASE}/${old}`)

      await expect(page).toHaveURL(`${BASE}/parametres/${section}`)
      await expect(page.getByRole('tab', { name: 'Paramètres' })).toHaveAttribute(
        'aria-selected',
        'true',
      )
    })
  }

  test('retour et avance du navigateur suivent les onglets', async ({ page }) => {
    await installPlanningScreens(page, ALL_KEYS)
    await page.goto(`${BASE}/tickets`)
    await page.getByRole('tab', { name: 'Planification' }).click()
    await page
      .getByRole('radiogroup', { name: 'Sections de la planification' })
      .getByText('Epics')
      .click()
    await expect(page).toHaveURL(/\/epics$/)

    await page.goBack()
    await expect(page).toHaveURL(/\/versions$/)
    await expect(page.getByRole('tab', { name: 'Planification' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await page.goForward()
    await expect(page).toHaveURL(/\/epics$/)
  })
})
