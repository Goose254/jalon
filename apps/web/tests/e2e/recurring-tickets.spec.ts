import type { Locator, Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import {
  installRecurrencesApi,
  RECURRENCE_IDS,
  seedRecurrences,
  seedRuns,
  type RecurrencesApiState,
} from '@tests/e2e/support/recurrencesApi'
import { installTemplatesApi, seedTemplates } from '@tests/e2e/support/templatesApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens, WORKER_PERMISSIONS } from '@tests/e2e/support/ticketsApi'
import { TYPE_IDS } from '@tests/e2e/support/ticketsData'

const SETTINGS = `/projets/${PROJECT_IDS.alpha}/parametres/recurrences`
const BASE = `/projects/${PROJECT_IDS.alpha}/recurrences`
const TABLE = 'Tickets récurrents du projet'
const DATES = 'Prochaines créations, à votre heure'
const ADD = 'Ajouter une récurrence'

const withRecurrences = async (
  page: Page,
  over: Partial<RecurrencesApiState> = { recurrences: seedRecurrences() },
): Promise<RecurrencesApiState> => {
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00.000Z'))
  await installTicketScreens(page, [...WORKER_PERMISSIONS, 'project.recurrence.manage'])
  await installTemplatesApi(page, { templates: seedTemplates() })
  // Le faux serveur des projets répond 404 aux autres chemins : le fuseau de l'instance est servi ici.
  await page.route('**/api/instance', (route) =>
    route.fulfill({
      json: { configured: true, name: 'Jalon', timezone: 'Europe/Paris', dateFormat: 'long' },
    }),
  )

  return installRecurrencesApi(page, over)
}

/** La personne connectée lit l'interface en anglais. */
const inEnglish = async (page: Page): Promise<void> => {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      json: {
        id: '00000000-0000-4000-8000-000000000001',
        email: 'ada.admin@example.com',
        displayName: 'Ada Admin',
        isInstanceAdmin: false,
        signInMethod: 'local',
        instancePermissions: [],
        preferences: { language: 'en', startPage: 'projects' },
      },
    }),
  )
}

/** Capture une fois les animations d'entrée terminées. */
const settledSnap = async (page: Page, name: string): Promise<void> => {
  await page.evaluate((): Promise<unknown> =>
    Promise.all(
      document
        .getAnimations()
        .map((animation: Animation) => animation.finished.catch((): undefined => undefined)),
    ),
  )
  await snap(page, name)
}

const fitsWidth = (page: Page): Promise<boolean> =>
  page.evaluate((): boolean => document.documentElement.scrollWidth <= window.innerWidth)

const openForm = async (page: Page): Promise<Locator> => {
  await page.getByRole('button', { name: ADD }).click()

  return page.getByRole('dialog', { name: ADD })
}

test.describe('tickets récurrents : réglages', () => {
  test.use({ timezoneId: 'Europe/Paris' })

  test('crée une récurrence depuis un modèle, avec les dates qui en découlent', async ({
    page,
  }) => {
    const state = await withRecurrences(page, {})
    await page.goto(SETTINGS)
    await expect(page.getByText('Aucun ticket récurrent')).toBeVisible()
    await settledSnap(page, 'recur-empty-desktop')

    const dialog = await openForm(page)
    await expect(dialog.getByRole('list', { name: DATES })).toContainText('28/12/2026 09:00')
    await dialog.getByLabel('Nom', { exact: true }).fill('Revue des anomalies')
    await dialog.getByLabel("Partir d'un modèle").selectOption({ label: 'Anomalie' })
    await expect(dialog.getByLabel('Titre', { exact: true })).toHaveValue('[Bug] ')
    await expect(dialog.getByText('Étapes pour reproduire')).toBeVisible()
    await dialog.getByLabel('Titre', { exact: true }).fill('[Bug] Revue de la semaine {semaine}')
    await dialog.getByRole('checkbox', { name: 'jeudi' }).check()
    await dialog.getByLabel('Heure', { exact: true }).selectOption('14')
    await expect(dialog.getByRole('list', { name: DATES }).getByRole('listitem')).toHaveText([
      '24/12/2026 14:00',
      '28/12/2026 14:00',
      '31/12/2026 14:00',
    ])
    await expect(dialog).toContainText('Tous les lundis et jeudis à 14 h (Europe/Paris)')
    await expect(dialog).toContainText('Titre du prochain ticket : [Bug] Revue de la semaine 52')
    await dialog.getByRole('list', { name: DATES }).scrollIntoViewIfNeeded()
    await settledSnap(page, 'recur-form-weekly-desktop')
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog).toHaveCount(0)

    expect(state.sent[`POST ${BASE}`]!.at(-1)).toMatchObject({
      name: 'Revue des anomalies',
      typeId: TYPE_IDS.bug,
      title: '[Bug] Revue de la semaine {semaine}',
      priority: 'high',
      labels: ['qa'],
      assignee: { to: 'nobody' },
      schedule: {
        frequency: { kind: 'weekly', every: 1, weekdays: [1, 4] },
        hour: 14,
        timeZone: 'Europe/Paris',
        startDate: '2026-12-22',
        end: { kind: 'never' },
      },
    })
    await expect(page.getByRole('table', { name: TABLE })).toContainText('Revue des anomalies')
  })

  test('chaque fréquence et chaque fin donnent leurs dates', async ({ page }) => {
    await withRecurrences(page, {})
    await page.goto(SETTINGS)
    const dialog = await openForm(page)
    const dates = dialog.getByRole('list', { name: DATES }).getByRole('listitem')

    await dialog.getByLabel('Fréquence').selectOption('daily')
    await dialog.getByRole('checkbox', { name: 'Jours ouvrés seulement' }).check()
    await expect(dates).toHaveText(['23/12/2026 09:00', '24/12/2026 09:00', '25/12/2026 09:00'])
    await dialog.getByLabel('Fin', { exact: true }).selectOption('count')
    await dialog.getByLabel("Nombre d'occurrences").fill('2')
    await expect(dates).toHaveCount(2)
    await dates.first().scrollIntoViewIfNeeded()
    await settledSnap(page, 'recur-form-daily-desktop')

    await dialog.getByLabel('Fréquence').selectOption('monthly')
    await dialog.getByLabel('Jour du mois').selectOption('last')
    await dialog.getByLabel('Fin', { exact: true }).selectOption('date')
    await dialog.getByLabel("Jusqu'au").fill('2027-02-28')
    await expect(dates).toHaveText(['31/12/2026 09:00', '31/01/2027 09:00', '28/02/2027 09:00'])
    await dates.first().scrollIntoViewIfNeeded()
    await settledSnap(page, 'recur-form-monthly-desktop')
    await dialog.getByLabel("Jusqu'au").fill('2026-12-22')
    await expect(dialog).toContainText('Aucune création à venir avec ce calendrier.')
  })

  test('liste, interrupteur, création à la demande, journal et suppression', async ({ page }) => {
    const state = await withRecurrences(page, {
      recurrences: seedRecurrences(),
      runs: { [RECURRENCE_IDS.backup]: seedRuns() },
    })
    await page.goto(SETTINGS)
    const table = page.getByRole('table', { name: TABLE })
    const backup = table.getByRole('row', { name: /Vérifier la sauvegarde/ })
    const report = table.getByRole('row', { name: /Bilan mensuel/ })
    await expect(backup).toContainText('Tous les lundis et jeudis à 9 h (Europe/Paris)')
    await expect(backup).toContainText('24/12/2026 09:00')
    await expect(report).toContainText('Le dernier jour du mois à 8 h (America/New_York)')
    await expect(report).toContainText('À corriger')
    await expect(report).toContainText('En pause')
    await settledSnap(page, 'recur-list-desktop')

    await backup.getByRole('switch').press('Space')
    await expect(backup.getByRole('switch')).not.toBeChecked()
    await expect(backup).toContainText('Éteinte')
    expect(state.sent[`PUT ${BASE}/${RECURRENCE_IDS.backup}/enabled`]).toEqual([{ enabled: false }])

    const menu = page.getByRole('button', { name: 'Autres actions pour Vérifier la sauvegarde' })
    await menu.click()
    await page.getByRole('menuitem', { name: 'Créer maintenant' }).click()
    await expect(page.getByRole('link', { name: 'ALP-4' })).toBeVisible()
    expect(state.sent[`POST ${BASE}/${RECURRENCE_IDS.backup}/run`]).toHaveLength(1)
    await settledSnap(page, 'recur-created-now-desktop')

    await menu.click()
    await page.getByRole('menuitem', { name: 'Journal' }).click()
    const runs = page.getByRole('dialog', { name: 'Journal de Vérifier la sauvegarde' })
    await expect(runs.getByRole('link', { name: 'ALP-3' })).toBeVisible()
    await expect(runs.getByRole('row', { name: /ALP-2/ })).toContainText('À la demande')
    await expect(runs.getByRole('row', { name: /14\/12\/2026/ })).toContainText('Manqué')
    await settledSnap(page, 'recur-runs-desktop')
    await page.keyboard.press('Escape')
    await expect(runs).toHaveCount(0)

    await menu.click()
    await page.getByRole('menuitem', { name: 'Supprimer' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await expect(backup).toHaveCount(0)
    expect(state.recurrences.map(({ id }) => id)).toEqual([RECURRENCE_IDS.report])
  })

  test('modifie une récurrence en n envoyant que le changement', async ({ page }) => {
    const state = await withRecurrences(page)
    await page.goto(SETTINGS)
    await page
      .getByRole('button', { name: 'Modifier la récurrence Vérifier la sauvegarde' })
      .click()
    const dialog = page.getByRole('dialog', { name: 'Modifier la récurrence' })
    await expect(dialog).toContainText('Sam Durand')
    await dialog.getByLabel('Nom', { exact: true }).fill('Sauvegarde')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(dialog).toHaveCount(0)
    expect(state.sent[`PATCH ${BASE}/${RECURRENCE_IDS.backup}`]).toEqual([{ name: 'Sauvegarde' }])
  })

  test('la liste et le formulaire se lisent en anglais', async ({ page }) => {
    await withRecurrences(page)
    await inEnglish(page)
    await page.goto(SETTINGS)
    const table = page.getByRole('table', { name: 'Recurring tickets of the project' })
    await expect(table).toContainText('Every Monday and Thursday at 9:00 (Europe/Paris)')
    await expect(table).toContainText('On the last day of the month at 8:00 (America/New_York)')
    await settledSnap(page, 'recur-list-en')
    await page.getByRole('button', { name: 'Edit the recurrence Vérifier la sauvegarde' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit the recurrence' })
    await dialog
      .getByRole('list', { name: 'Next creations, in your time' })
      .scrollIntoViewIfNeeded()
    await settledSnap(page, 'recur-form-en')
  })

  test('la fiche d un ticket attribue sa création à la récurrence', async ({ page }) => {
    const tickets = await installTicketScreens(page)
    tickets.recurring[3] = { id: RECURRENCE_IDS.backup, name: 'Vérifier la sauvegarde' }
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets/3`)
    await page.getByRole('tab', { name: 'Historique' }).click()
    await expect(
      page.getByRole('listitem').filter({ hasText: 'Récurrence : Vérifier la sauvegarde' }),
    ).toBeVisible()
    await expect(page.getByText('Un compte supprimé')).toHaveCount(0)
    await settledSnap(page, 'recur-history-desktop')
  })
})

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`tickets récurrents à 360 px, thème ${colorScheme}`, () => {
    test.use({ viewport: { width: 360, height: 800 }, colorScheme, timezoneId: 'Europe/Paris' })

    test('l état vide, la liste, le formulaire et le journal tiennent dans la largeur', async ({
      page,
    }) => {
      const state = await withRecurrences(page, {})
      await page.goto(SETTINGS)
      await expect(page.getByText('Aucun ticket récurrent')).toBeVisible()
      expect(await fitsWidth(page)).toBe(true)
      await settledSnap(page, `recur-empty-${colorScheme}`)

      state.recurrences = seedRecurrences()
      state.runs[RECURRENCE_IDS.backup] = seedRuns()
      await page.reload()
      const table = page.getByRole('table', { name: TABLE })
      await expect(table).toBeVisible()
      expect(await fitsWidth(page)).toBe(true)
      await table.scrollIntoViewIfNeeded()
      await settledSnap(page, `recur-list-${colorScheme}`)

      await page
        .getByRole('button', { name: 'Modifier la récurrence Vérifier la sauvegarde' })
        .click()
      const editor = page.getByRole('dialog', { name: 'Modifier la récurrence' })
      await expect(editor.getByLabel('Nom', { exact: true })).toHaveValue('Vérifier la sauvegarde')
      expect(await fitsWidth(page)).toBe(true)
      await settledSnap(page, `recur-form-top-${colorScheme}`)
      await editor.getByLabel('Fréquence').scrollIntoViewIfNeeded()
      await settledSnap(page, `recur-form-middle-${colorScheme}`)
      await editor.getByRole('list', { name: DATES }).scrollIntoViewIfNeeded()
      await settledSnap(page, `recur-form-bottom-${colorScheme}`)
      await page.keyboard.press('Escape')
      await expect(editor).toHaveCount(0)

      await page.getByRole('button', { name: 'Autres actions pour Vérifier la sauvegarde' }).click()
      await page.getByRole('menuitem', { name: 'Journal' }).click()
      await expect(
        page.getByRole('dialog', { name: 'Journal de Vérifier la sauvegarde' }),
      ).toBeVisible()
      expect(await fitsWidth(page)).toBe(true)
      await settledSnap(page, `recur-runs-${colorScheme}`)
    })
  })
}
