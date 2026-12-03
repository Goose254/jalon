import { installOverviewApi, installReportsApi, VELOCITY } from '@tests/e2e/support/overviewApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

const REPORTS = `/projets/${PROJECT_IDS.alpha}/rapports`

test.use({ viewport: { width: 1280, height: 720 } })

const tile = (page: import('@playwright/test').Page, label: string) =>
  page.locator('dl').filter({ has: page.getByText(label, { exact: true }) })

const tableRows = async (page: import('@playwright/test').Page): Promise<string[][]> =>
  page
    .getByRole('region')
    .locator('table tbody tr')
    .evaluateAll((rows) =>
      rows.map((row) => [...row.querySelectorAll('th,td')].map((cell) => cell.textContent ?? '')),
    )

test.describe('rapports', () => {
  test("l'onglet n'existe que lorsque le projet a de quoi mesurer", async ({ page }) => {
    await installTicketScreens(page)
    await installOverviewApi(page)
    await installReportsApi(page, { available: false, hasIssues: false, sprints: [], versions: [] })
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)
    await expect(page.getByRole('tab', { name: 'Tickets' })).toBeVisible()

    await expect(page.getByRole('tab', { name: 'Rapports' })).toHaveCount(0)
  })

  test('burndown : les tuiles, le tableau et le graphique disent les mêmes nombres', async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installReportsApi(page)
    await page.goto(REPORTS)

    await expect(page.getByRole('tab', { name: 'Rapports', selected: true })).toBeVisible()
    await expect(tile(page, 'Engagé au départ')).toContainText('11')
    await expect(tile(page, 'Terminé')).toContainText('8')
    await expect(tile(page, 'Reste à faire')).toContainText('8')
    await expect(tile(page, 'Ajouté en cours de sprint')).toContainText('8')
    await expect(tile(page, 'Retiré en cours de sprint')).toContainText('2')
    expect(await tableRows(page)).toEqual([
      ['02/11', '11', '11', '11'],
      ['03/11', '11', '8,3', '11'],
      ['04/11', '14', '5,5', '19'],
      ['05/11', '8', '2,8', '16'],
      ['06/11', '8', '0', '16'],
    ])
    await expect(page.locator('svg path[class*="marker"]')).toHaveCount(3)
    await expect(page.getByText('Un ticket ajouté au sprint après son démarrage')).toBeVisible()
  })

  test('burndown : les flèches parcourent les jours et affichent les valeurs du tableau', async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installReportsApi(page)
    await page.goto(REPORTS)
    const plot = page.getByRole('group', { name: /Burndown du sprint Sprint 1\./ })

    await plot.focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')

    const tip = page.getByRole('status')
    await expect(tip).toContainText('04/11')
    await expect(tip).toContainText('Reste à faire : 14')
    await expect(tip).toContainText('Droite idéale : 5,5')
    await expect(tip).toContainText('1 entré(s), 0 sorti(s), estimation 0')
  })

  test('burndown en nombre de tickets', async ({ page }) => {
    await installTicketScreens(page)
    const api = await installReportsApi(page)
    await page.goto(REPORTS)

    await page
      .locator('label')
      .filter({ hasText: /^Tickets$/ })
      .click()

    await expect(tile(page, 'Engagé au départ')).toContainText('4')
    expect(api.seen.some((entry) => entry.includes('metric=issues'))).toBe(true)
  })

  test('vélocité : la moyenne et les sprints, avec le tableau exact', async ({ page }) => {
    await installTicketScreens(page)
    await installReportsApi(page)
    await page.goto(`${REPORTS}?rapport=velocity`)

    await expect(tile(page, 'Moyenne terminée')).toContainText('8')
    await expect(tile(page, 'Moyenne engagée')).toContainText('10,5')
    await expect(tile(page, 'Sprints pris en compte')).toContainText('2')
    expect(await tableRows(page)).toEqual([
      ['Sprint 1', '11', '8'],
      ['Sprint 2', '10', '8'],
    ])
  })

  test('vélocité sans sprint clos : un état vide qui dit pourquoi', async ({ page }) => {
    await installTicketScreens(page)
    await installReportsApi(page, { velocity: { sprints: [], average: null } })
    await page.goto(`${REPORTS}?rapport=velocity`)

    await expect(page.getByRole('heading', { name: 'Aucun sprint clos' })).toBeVisible()
    void VELOCITY
  })

  test('flux cumulé : la pile et le tableau donnent les mêmes totaux, du terminé en bas', async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installReportsApi(page)
    await page.goto(`${REPORTS}?rapport=flow`)

    await expect(tile(page, 'Tickets au total')).toContainText('3')
    expect(await tableRows(page)).toEqual([
      ['02/11', '0', '0', '2', '2'],
      ['03/11', '0', '1', '2', '3'],
      ['04/11', '0', '2', '1', '3'],
      ['05/11', '1', '1', '1', '3'],
    ])
  })

  test('flux cumulé : une période inversée est signalée et ne demande rien au serveur', async ({
    page,
  }) => {
    await installTicketScreens(page)
    const api = await installReportsApi(page)
    await page.goto(`${REPORTS}?rapport=flow`)
    await expect(tile(page, 'Tickets au total')).toBeVisible()
    const before = api.seen.length

    await page.getByRole('textbox', { name: 'Du' }).fill('2099-01-01')

    await expect(page.getByText('Période invalide')).toBeVisible()
    expect(api.seen.length).toBe(before)
  })

  test('durée de traitement : médiane, 85e centile et nombre exacts, nuage et distribution', async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installReportsApi(page)
    await page.goto(`${REPORTS}?rapport=cycle`)

    await expect(tile(page, 'Médiane')).toContainText('2 jours')
    await expect(tile(page, '85e centile')).toContainText('10 jours')
    await expect(tile(page, 'Tickets mesurés')).toContainText('5')
    await expect(tile(page, 'Sans départ')).toContainText('1')
    await expect(page.locator('svg circle')).toHaveCount(5)
    await expect(
      page.getByRole('region', { name: 'Durée de chaque ticket terminé' }).locator('tbody tr'),
    ).toHaveCount(5)
  })

  test('durée de traitement sans ticket mesuré : « pas assez de données »', async ({ page }) => {
    await installTicketScreens(page)
    await installReportsApi(page, {
      cycle: {
        from: 'a',
        to: 'b',
        truncated: false,
        stats: { count: 0, median: null, p85: null, min: null, max: null },
        points: [],
        distribution: [],
        withoutStart: 3,
      },
    })
    await page.goto(`${REPORTS}?rapport=cycle`)

    await expect(page.getByText('Pas assez de données')).toBeVisible()
    await expect(tile(page, 'Sans départ')).toContainText('3')
  })

  test("avancement d'une version : tuiles, tableau et liste de ce qui reste", async ({ page }) => {
    await installTicketScreens(page)
    await installReportsApi(page)
    await page.goto(`${REPORTS}?rapport=version`)

    await expect(tile(page, 'Portée')).toContainText('8')
    await expect(tile(page, 'Reste à faire')).toContainText('3')
    await expect(tile(page, 'Tickets restants')).toContainText('1')
    await expect(page.getByRole('listitem').filter({ hasText: 'ALP-2' })).toContainText('3 pt')
    expect(await tableRows(page)).toEqual([
      ['02/11', '7', '0', '7'],
      ['03/11', '10', '0', '10'],
      ['04/11', '10', '5', '5'],
      ['05/11', '8', '5', '3'],
    ])
  })

  test("sans sprint démarré ni ticket : burndown, flux cumulé et durée disent pourquoi il n'y a rien", async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installReportsApi(page, {
      sprints: [],
      hasIssues: false,
      versions: [{ id: 'v1', name: '1.0', state: 'unreleased' }],
    })
    await page.goto(REPORTS)

    await expect(page.getByRole('heading', { name: 'Aucun sprint démarré' })).toBeVisible()
    await page
      .locator('label')
      .filter({ hasText: /^Flux cumulé$/ })
      .click()
    await expect(page.getByRole('heading', { name: 'Pas de ticket' })).toBeVisible()
    await page
      .locator('label')
      .filter({ hasText: /^Durée de traitement$/ })
      .click()
    await expect(page.getByRole('heading', { name: 'Pas de ticket' })).toBeVisible()
  })

  test('sans version : un état vide', async ({ page }) => {
    await installTicketScreens(page)
    await installReportsApi(page, { versions: [] })
    await page.goto(`${REPORTS}?rapport=version`)

    await expect(page.getByRole('heading', { name: 'Aucune version' })).toBeVisible()
  })

  test('chaque rapport tient à 1280 px sans défilement horizontal et se lit en sombre comme en clair', async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installReportsApi(page)
    for (const view of ['burndown', 'velocity', 'flow', 'cycle', 'version']) {
      await page.goto(`${REPORTS}?rapport=${view}`)
      await expect(page.locator('figure').first()).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )

      expect(overflow, view).toBeLessThanOrEqual(0)
    }
    await page.emulateMedia({ colorScheme: 'dark' })
    await expect(page.locator('figure').first()).toBeVisible()
  })
})
