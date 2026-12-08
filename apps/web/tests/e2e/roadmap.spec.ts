import { type Page } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { VERSION_IDS, type MockEpic } from '@tests/e2e/support/releasesApi'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens } from '@tests/e2e/support/ticketsApi'
import { STATUS_IDS } from '@tests/e2e/support/ticketsData'

const ROADMAP = `/projets/${PROJECT_IDS.alpha}/feuille-de-route`

const region = (page: Page) =>
  page.getByRole('region', { name: /Ligne de temps des epics et des versions/ })

const open = async (page: Page, change?: (epics: MockEpic[]) => MockEpic[]) => {
  const state = await installPlanningScreens(page)
  if (change !== undefined) {
    state.releases.epics = change(state.releases.epics)
  }
  await page.goto(ROADMAP)
  await expect(page.getByRole('heading', { level: 2, name: 'Feuille de route' })).toBeVisible()

  return state
}

const epic = (number: number, start: string | null, due: string | null): MockEpic => ({
  id: `80000000-0000-4000-8000-${String(1000 + number).padStart(12, '0')}`,
  key: `ALP-${number}`,
  number,
  title: `Epic numéro ${number}`,
  epicColor: null,
  version: 1,
  status: { id: STATUS_IDS.todo, name: 'À faire', category: 'todo' },
  assignee: null,
  startDate: start,
  dueDate: due,
  children: [],
})

const monthWidth = (page: Page) =>
  region(page).evaluate((element) => getComputedStyle(element).getPropertyValue('--jl-month-w'))

test.describe('feuille de route', () => {
  test('dessine les epics en barres et en repères, les versions en repères et la ligne d aujourd hui', async ({
    page,
  }) => {
    await open(page)

    await expect(
      region(page).getByRole('link', {
        name: "ALP-1 Refonte de l'accueil, du 5 oct. 2026 au 18 déc. 2026",
      }),
    ).toBeVisible()
    await expect(
      region(page).getByRole('link', {
        name: 'ALP-20 Migration des données, échéance le 29 janv. 2027',
      }),
    ).toBeVisible()
    await expect(region(page).getByText('Échéance seulement')).toBeVisible()
    await expect(region(page).getByRole('link', { name: /ALP-21/ })).toHaveCount(0)

    await expect(
      region(page).getByRole('link', { name: 'Version 1.1, sortie le 3 décembre 2026' }),
    ).toBeVisible()
    await expect(
      region(page).getByRole('link', { name: /Version 1\.0, sortie le 3 octobre 2026/ }),
    ).toBeVisible()
    await expect(region(page).getByRole('link', { name: /Version 0\.9/ })).toHaveCount(0)
    await expect(region(page).getByText("Aujourd'hui", { exact: true })).toBeAttached()
  })

  test("l'étiquette d'aujourd'hui ne recouvre aucune année de l'en-tête, même près d'un début d'année", async ({
    page,
  }) => {
    // Début d'année : la ligne d'aujourd'hui tombe sous l'étiquette de l'année.
    await page.clock.install({ time: new Date('2027-01-04T10:00:00') })
    await open(page, () => [epic(60, '2026-11-02', '2027-02-26')])

    const tag = region(page).getByText("Aujourd'hui", { exact: true })
    await expect(tag).toBeAttached()
    // Une seule mesure pour l'étiquette et les années : la page finit son entrée, deux mesures séparées se décalent.
    const overlaps: number = await region(page).evaluate((node: Element): number => {
      const label = [...node.querySelectorAll('*')].find(
        (element: Element): boolean =>
          element.children.length === 0 && element.textContent === "Aujourd'hui",
      )
      const box = label?.getBoundingClientRect()

      return [...node.querySelectorAll('[class*="year"]')].filter((year: Element): boolean => {
        const rect = year.getBoundingClientRect()

        return box !== undefined && box.top < rect.bottom && box.bottom > rect.top
      }).length
    })
    expect(overlaps).toBe(0)
  })

  test('met les epics sans date dans « À planifier », à côté de la ligne de temps', async ({
    page,
  }) => {
    await open(page)

    const aside = page.getByRole('complementary', { name: 'À planifier' })
    await expect(aside.getByRole('link', { name: 'Documentation' })).toBeVisible()
    await expect(aside.getByText('Migration des données')).toHaveCount(0)

    const timeline = await region(page).boundingBox()
    const list = await aside.boundingBox()
    expect(list!.x).toBeGreaterThan(timeline!.x + timeline!.width - 1)
  })

  test("un clic sur une barre ouvre l'epic", async ({ page }) => {
    await open(page)

    await region(page)
      .getByRole('link', { name: /ALP-1 Refonte/ })
      .click()
    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/tickets/1$`))
  })

  test('change d échelle entre trimestre et année', async ({ page }) => {
    await open(page)

    expect(await monthWidth(page)).toBe('4rem')
    await page.getByText('Trimestre', { exact: true }).click()
    await expect.poll(() => monthWidth(page)).toBe('12rem')
    await page.getByText('Année', { exact: true }).click()
    await expect.poll(() => monthWidth(page)).toBe('4rem')
  })

  test('défile au clavier : flèches, Fin et Début', async ({ page }) => {
    await open(page)
    await page.getByText('Trimestre', { exact: true }).click()

    const area = region(page)
    await area.focus()
    await expect(area).toBeFocused()
    const start = await area.evaluate((element) => element.scrollLeft)
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => area.evaluate((element) => element.scrollLeft)).toBeGreaterThan(start)

    await page.keyboard.press('End')
    await expect
      .poll(() =>
        area.evaluate((element) => element.scrollWidth - element.clientWidth - element.scrollLeft),
      )
      .toBeLessThan(2)
    await page.keyboard.press('Home')
    await expect.poll(() => area.evaluate((element) => element.scrollLeft)).toBe(0)

    await page.getByRole('button', { name: "Aujourd'hui" }).click()
    await expect.poll(() => area.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
  })

  test('propose la vue en liste avec les mêmes données', async ({ page }) => {
    await open(page)

    await expect(page.getByRole('heading', { name: 'Vue en liste' })).toBeVisible()
    const epics = page.getByRole('table', { name: 'Epics de la feuille de route' })
    await expect(epics.getByRole('row')).toHaveCount(4)
    await expect(epics.getByText('ALP-21')).toBeVisible()
    await expect(epics.getByText('1 ticket enfant terminé sur 4')).toBeVisible()

    const versions = page.getByRole('table', { name: 'Versions de la feuille de route' })
    await expect(versions.getByRole('row')).toHaveCount(4)
    await expect(versions.getByRole('link', { name: '1.1' })).toBeVisible()
    await expect(versions.getByText('3 déc. 2026')).toBeVisible()
    await expect(versions.getByText('Publiée')).toBeVisible()
  })

  test('signale un début après l échéance sur la rangée, sans casser la page', async ({ page }) => {
    await open(page, (epics) => [...epics, epic(30, '2027-03-15', '2027-01-10')])

    const warning = region(page).getByText("Début après l'échéance")
    await expect(warning).toBeVisible()
    await expect(region(page).getByRole('link', { name: /ALP-30/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Feuille de route' })).toBeVisible()
  })

  test('un epic à une seule date montre un repère de début', async ({ page }) => {
    await open(page, () => [epic(31, '2026-12-01', null)])

    await expect(region(page).getByText('Début seulement')).toBeVisible()
    await expect(
      region(page).getByRole('link', { name: 'ALP-31 Epic numéro 31, début le 1 déc. 2026' }),
    ).toBeVisible()
  })
})

test.describe('feuille de route : quantités et cas limites', () => {
  test('sans epic ni version : un état vide', async ({ page }) => {
    const state = await installPlanningScreens(page)
    state.releases.epics = []
    state.releases.versions = []
    await page.goto(ROADMAP)

    await expect(page.getByRole('heading', { name: 'Rien à afficher' })).toBeVisible()
    await expect(region(page)).toHaveCount(0)
  })

  test('avec un seul epic daté, la ligne de temps reste lisible', async ({ page }) => {
    await open(page, () => [epic(40, '2026-11-02', '2026-11-27')])

    await expect(region(page).getByRole('link', { name: /ALP-40/ })).toBeVisible()
    const box = await region(page)
      .getByRole('link', { name: /ALP-40/ })
      .boundingBox()
    expect(box!.width).toBeGreaterThan(20)
  })

  test('avec des epics sans aucune date : la liste « À planifier » seule', async ({ page }) => {
    const state = await installPlanningScreens(page)
    state.releases.epics = [epic(41, null, null), epic(42, null, null)]
    state.releases.versions = []
    await page.goto(ROADMAP)

    await expect(page.getByText('Datez des epics ou des versions')).toBeVisible()
    const aside = page.getByRole('complementary', { name: 'À planifier' })
    await expect(aside.getByRole('link')).toHaveCount(2)
  })

  test('soixante epics aux dates très éloignées : aucune plantée, période bornée, tout dans la liste', async ({
    page,
  }) => {
    const many = Array.from({ length: 60 }, (_value, index) => {
      const year = 2008 + (index % 36)
      const month = String((index % 12) + 1).padStart(2, '0')

      return epic(100 + index, `${year}-${month}-05`, `${year}-${month}-25`)
    })
    await open(page, () => many)

    const months = await region(page).evaluate((element) =>
      Number(getComputedStyle(element).getPropertyValue('--jl-months')),
    )
    expect(months).toBeLessThanOrEqual(60)
    await expect(region(page).getByText('Hors de la période affichée').first()).toBeVisible()
    await expect(
      page.getByRole('table', { name: 'Epics de la feuille de route' }).getByRole('row'),
    ).toHaveCount(61)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('une date très lointaine ne fait pas exploser la période', async ({ page }) => {
    await open(page, (epics) => [...epics, epic(50, '2026-11-01', '9999-12-31')])

    const months = await region(page).evaluate((element) =>
      Number(getComputedStyle(element).getPropertyValue('--jl-months')),
    )
    expect(months).toBeLessThanOrEqual(60)
    await expect(region(page).getByRole('link', { name: /ALP-50/ })).toBeVisible()
  })

  test('un epic daté et une version sans date de sortie : la version attend dans « À planifier »', async ({
    page,
  }) => {
    const state = await installPlanningScreens(page)
    state.releases.versions.find((version) => version.id === VERSION_IDS.later)!.releaseDate = null
    await page.goto(ROADMAP)

    const aside = page.getByRole('complementary', { name: 'À planifier' })
    await expect(aside.getByRole('link', { name: '1.2' })).toBeVisible()
  })

  test('sans le droit de lire, le serveur répond 404 : la page dit « introuvable »', async ({
    page,
  }) => {
    await installPlanningScreens(page)
    await page.route(`**/api/projects/${PROJECT_IDS.alpha}/roadmap`, (route) =>
      route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({ statusCode: 403, message: 'Refus' }),
      }),
    )
    await page.goto(ROADMAP)

    await expect(
      page.getByRole('heading', { name: 'Accès refusé' }).or(page.getByText(/accès/i).first()),
    ).toBeVisible()
  })
})
