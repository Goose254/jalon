import type { Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTimeScreens, TIME_LEAD, TIME_MEMBER } from '@tests/e2e/support/timeApi'

const TICKET = `/projets/${PROJECT_IDS.alpha}/tickets/2`
const TIME_TAB = `${TICKET}?tab=time`
const REPORTS = `/projets/${PROJECT_IDS.alpha}/rapports?rapport=time`
const TIME_API = `/projects/${PROJECT_IDS.alpha}/issues/2/time`

/** Capture une fois les animations d'entrée terminées. */
const settledSnap = async (page: Page, name: string): Promise<void> => {
  await page.evaluate((): Promise<unknown> =>
    Promise.all(document.getAnimations().map((animation: Animation) => animation.finished)),
  )
  await snap(page, name)
}

/** Choisit une option d'un filtre segmenté par son libellé visible. */
const pick = (page: Page, name: string): Promise<void> =>
  page
    .locator('label')
    .filter({ hasText: new RegExp(`^${name}$`) })
    .click()

const fitsWidth = (page: Page): Promise<boolean> =>
  page.evaluate((): boolean => document.documentElement.scrollWidth <= window.innerWidth)

test.use({ viewport: { width: 1280, height: 900 } })

test.beforeEach(async ({ page }) => {
  // Jeudi 10 décembre 2026 : les périodes du rapport en dépendent.
  await page.clock.setFixedTime(new Date('2026-12-10T10:00:00'))
})

test.describe('suivi du temps désactivé', () => {
  test('ni ligne, ni onglet, ni rapport, même avec les droits', async ({ page }) => {
    await installTimeScreens(page, TIME_LEAD, false)
    await page.goto(TIME_TAB)

    await expect(page.getByRole('heading', { level: 1, name: 'Page de connexion' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Historique' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Temps' })).toHaveCount(0)
    await expect(page.getByText('Temps passé')).toHaveCount(0)
    await expect(page.getByRole('tab', { name: 'Commentaires', selected: true })).toBeVisible()

    await page.goto(REPORTS)
    await expect(page.getByRole('radio', { name: 'Burndown' })).toBeChecked()
    await expect(page.getByRole('radio', { name: 'Temps' })).toHaveCount(0)
  })

  test('les paramètres généraux activent le suivi du temps', async ({ page }) => {
    const state = await installProjectsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/parametres`)

    const toggle = page.getByRole('switch', { name: 'Suivi du temps' })
    await expect(toggle).not.toBeChecked()
    await toggle.focus()
    await page.keyboard.press('Space')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('Les réglages sont enregistrés.')).toBeVisible()
    expect(state.sent[`PATCH /projects/${PROJECT_IDS.alpha}`]?.at(-1)).toEqual({
      timeTrackingEnabled: true,
    })
  })
})

test.describe('temps du ticket', () => {
  test('saisit, modifie et supprime au clavier seul', async ({ page }) => {
    const state = await installTimeScreens(page, TIME_MEMBER)
    await page.goto(TIME_TAB)

    const panel = page.getByRole('tabpanel', { name: 'Temps' })
    await expect(panel.getByText('Seules vos saisies sont listées')).toBeVisible()
    const open = panel.getByRole('button', { name: 'Saisir du temps' })
    await open.focus()
    await page.keyboard.press('Enter')

    const dialog = page.getByRole('dialog', { name: 'Saisir du temps' })
    await expect(dialog.getByLabel('Durée')).toBeFocused()
    await expect(dialog.getByText("Pas d'unité jour")).toBeVisible()
    await expect(dialog.getByLabel('Date')).toHaveValue('2026-12-10')
    await page.keyboard.type('1h 15m')
    // Le champ de date compte un arrêt par segment (jour, mois, année) : tabuler jusqu'à la note.
    const note = dialog.getByLabel('Note')
    for (
      let step = 0;
      step < 6 && !(await note.evaluate((node) => node === document.activeElement));
      step++
    ) {
      await page.keyboard.press('Tab')
    }
    await expect(note).toBeFocused()
    await page.keyboard.type('Corrections')
    await settledSnap(page, 'time-dialog-light')
    await dialog.getByLabel('Durée').focus()
    await page.keyboard.press('Enter')

    await expect(dialog).toHaveCount(0)
    await expect(open).toBeFocused()
    expect(state.sent[`POST ${TIME_API}/entries`]?.at(-1)).toEqual({
      minutes: 75,
      workedOn: '2026-12-10',
      note: 'Corrections',
    })
    const list = panel.getByRole('list', { name: 'Saisies de temps' })
    await expect(list.getByRole('listitem')).toHaveCount(2)
    await expect(list.getByText('Corrections')).toBeVisible()

    const edit = panel.getByRole('button', { name: 'Modifier la saisie du 9 décembre 2026' })
    await edit.focus()
    await page.keyboard.press('Enter')
    const editing = page.getByRole('dialog', { name: 'Modifier la saisie' })
    await expect(editing.getByLabel('Durée')).toHaveValue('1 h 30')
    await expect(editing.getByLabel('Durée')).toBeFocused()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('2h')
    await page.keyboard.press('Enter')
    await expect(editing).toHaveCount(0)
    await expect(edit).toBeFocused()
    expect(state.sent[`PATCH ${TIME_API}/entries/w1`]?.at(-1)).toMatchObject({ minutes: 120 })

    const remove = panel.getByRole('button', { name: 'Supprimer la saisie du 9 décembre 2026' })
    await remove.focus()
    await page.keyboard.press('Enter')
    const confirm = page.getByRole('alertdialog', { name: 'Supprimer cette saisie ?' })
    await expect(confirm.getByRole('button', { name: 'Annuler' })).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(confirm).toHaveCount(0)
    await expect(list.getByRole('listitem')).toHaveCount(1)
    await expect(panel.locator('[tabindex="-1"]').first()).toBeFocused()
  })

  test('estimation sur place et dépassement dit en toutes lettres', async ({ page }) => {
    const state = await installTimeScreens(page, TIME_MEMBER)
    await page.goto(TICKET)

    await expect(page.getByText('2 h 30 sur 2 h')).toBeVisible()
    await expect(page.getByText('Dépassement de 30 min')).toBeVisible()
    await page.getByText('Dépassement de 30 min').scrollIntoViewIfNeeded()
    await settledSnap(page, 'time-side-over-light')

    await page.getByRole('button', { name: 'Modifier : Temps estimé' }).click()
    const field = page.getByRole('textbox', { name: 'Temps estimé' })
    await field.fill('4h')
    await field.press('Enter')

    await expect(page.getByText('2 h 30 sur 4 h')).toBeVisible()
    await expect(page.getByText('Reste 1 h 30')).toBeVisible()
    expect(state.sent[`PUT ${TIME_API}/estimate`]?.at(-1)).toEqual({ minutes: 240 })
  })

  test('un membre ne voit que ses saisies, un responsable celles de chacun', async ({ page }) => {
    await installTimeScreens(page, TIME_MEMBER)
    await page.goto(TIME_TAB)
    const panel = page.getByRole('tabpanel', { name: 'Temps' })
    await expect(panel.getByRole('listitem')).toHaveCount(1)
    await expect(panel.getByText('Sam Durand')).toHaveCount(0)
    await expect(page.getByText('2 h 30 sur 2 h')).toBeVisible()

    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await installTimeScreens(page, TIME_LEAD)
    await page.goto(TIME_TAB)
    await expect(panel.getByRole('listitem')).toHaveCount(2)
    await expect(panel.getByText('Sam Durand')).toBeVisible()
    await expect(panel.getByText('Seules vos saisies')).toHaveCount(0)
    await expect(panel.getByRole('button', { name: /Supprimer la saisie/ })).toHaveCount(2)
    await settledSnap(page, 'time-tab-lead-light')
  })

  test('un lecteur voit les sommes sans pouvoir saisir', async ({ page }) => {
    await installTimeScreens(page, ['project.read'])
    await page.goto(TIME_TAB)

    await expect(page.getByText('2 h 30 sur 2 h')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Saisir du temps' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Modifier : Temps estimé' })).toHaveCount(0)
  })
})

test.describe('rapport de temps', () => {
  test('périodes, regroupements et export pour qui voit le temps de chacun', async ({ page }) => {
    const state = await installTimeScreens(page, TIME_LEAD)
    await page.goto(REPORTS)

    await expect(page.getByRole('radio', { name: 'Temps' })).toBeChecked()
    await expect(page.getByText('Ada Admin', { exact: true }).last()).toBeVisible()
    await expect(page.getByText('8 h 30')).toBeVisible()
    expect(state.seen.at(-1)).toContain('from=2026-12-07&to=2026-12-13&group=person')
    await expect(page.getByRole('button', { name: 'Exporter en CSV' })).toBeVisible()
    await settledSnap(page, 'time-report-person-light')

    await page.getByLabel('Période').selectOption('lastMonth')
    await pick(page, 'Ticket')
    await expect(page.getByRole('link', { name: 'ALP-2 Page de connexion' })).toBeVisible()
    await expect(page.getByText('dépassée de 2 h 30')).toBeVisible()
    expect(state.seen.at(-1)).toContain('from=2026-11-01&to=2026-11-30&group=ticket')
    await settledSnap(page, 'time-report-ticket-light')

    await pick(page, 'Epic')
    await expect(page.getByText('Sans epic')).toBeVisible()
    await pick(page, 'Semaine')
    await expect(page.getByText('Semaine du 30 nov. 2026')).toBeVisible()

    await page.getByLabel('Période').selectOption('custom')
    await page.getByRole('textbox', { name: 'Du' }).fill('2026-11-15')
    await expect.poll(() => state.seen.at(-1)).toContain('from=2026-11-15&to=2026-11-30')

    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Exporter en CSV' }).click()
    await download
    expect(state.seen.at(-1)).toContain('/reports/time/export?from=2026-11-15&to=2026-11-30')
  })

  test("un membre ne voit que son temps, le sait, et n'a pas d'export", async ({ page }) => {
    await installTimeScreens(page, TIME_MEMBER)
    await page.goto(REPORTS)

    await expect(page.getByText('Vous voyez uniquement votre propre temps')).toBeVisible()
    await expect(page.getByText('Sam Durand')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Exporter en CSV' })).toHaveCount(0)
  })
})

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`écrans du temps, ${colorScheme}`, () => {
    test.use({ colorScheme })

    test('fiche et rapport, en large', async ({ page }) => {
      await installTimeScreens(page, TIME_LEAD)
      await page.goto(TIME_TAB)
      await expect(page.getByRole('tabpanel', { name: 'Temps' }).getByRole('listitem')).toHaveCount(
        2,
      )
      await settledSnap(page, `time-ticket-${colorScheme}`)
      await page.getByText('Temps passé').scrollIntoViewIfNeeded()
      await settledSnap(page, `time-side-${colorScheme}`)

      await page.goto(REPORTS)
      await pick(page, 'Epic')
      await expect(page.getByRole('link', { name: "ALP-1 Refonte de l'accueil" })).toBeVisible()
      await settledSnap(page, `time-report-${colorScheme}`)
    })

    test('à 360 px, sans débordement', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 })
      await installTimeScreens(page, TIME_LEAD)
      await page.goto(TIME_TAB)
      await expect(page.getByRole('tabpanel', { name: 'Temps' }).getByRole('listitem')).toHaveCount(
        2,
      )
      expect(await fitsWidth(page)).toBe(true)
      await page.getByText('Temps passé').scrollIntoViewIfNeeded()
      await settledSnap(page, `time-side-phone-${colorScheme}`)
      await page.getByRole('tabpanel', { name: 'Temps' }).scrollIntoViewIfNeeded()
      await settledSnap(page, `time-ticket-phone-${colorScheme}`)

      await page
        .getByRole('tabpanel', { name: 'Temps' })
        .getByRole('button', { name: 'Saisir du temps' })
        .click()
      await expect(page.getByRole('dialog', { name: 'Saisir du temps' })).toBeVisible()
      await settledSnap(page, `time-dialog-phone-${colorScheme}`)
      await page.keyboard.press('Escape')

      await page.goto(REPORTS)
      await pick(page, 'Ticket')
      await expect(page.getByRole('link', { name: 'ALP-2 Page de connexion' })).toBeVisible()
      expect(await fitsWidth(page)).toBe(true)
      await settledSnap(page, `time-report-phone-${colorScheme}`)
    })
  })
}
