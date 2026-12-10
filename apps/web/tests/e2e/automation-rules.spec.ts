/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Locator, Page } from '@playwright/test'

import {
  installAutomationApi,
  RULE_IDS,
  seedRules,
  type AutomationApiState,
} from '@tests/e2e/support/automationApi'
import { snap } from '@tests/e2e/support/evidence'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens, WORKER_PERMISSIONS } from '@tests/e2e/support/ticketsApi'
import { STATUS_IDS } from '@tests/e2e/support/ticketsData'

const SETTINGS = `/projets/${PROJECT_IDS.alpha}/parametres/automatisation`
const BASE = `/projects/${PROJECT_IDS.alpha}/automation-rules`

const withRules = async (
  page: Page,
  over: Partial<AutomationApiState> = { rules: seedRules() },
): Promise<AutomationApiState> => {
  await installTicketScreens(page, [...WORKER_PERMISSIONS, 'project.automation.manage'])

  return installAutomationApi(page, over)
}

/** Choisit une option d'une liste native au clavier seul : flèche vers le bas jusqu'au libellé voulu. */
const chooseByKeyboard = async (select: Locator, label: string): Promise<void> => {
  await select.focus()
  await select.press('Home')
  for (let step = 0; step < 20; step += 1) {
    const current: string = await select.evaluate(
      (element: HTMLSelectElement): string => element.selectedOptions[0]?.textContent ?? '',
    )
    if (current === label) {
      return
    }
    await select.press('ArrowDown')
  }
  throw new Error(`Option introuvable : ${label}`)
}

/** Capture une fois les animations d'entrée terminées. */
const settledSnap = async (page: Page, name: string): Promise<void> => {
  await page.evaluate((): Promise<unknown> =>
    Promise.all(document.getAnimations().map((animation: Animation) => animation.finished)),
  )
  await snap(page, name)
}

const fitsWidth = (page: Page): Promise<boolean> =>
  page.evaluate((): boolean => document.documentElement.scrollWidth <= window.innerWidth)

test.describe("règles d'automatisation : réglages", () => {
  test('crée une règle depuis un exemple, au clavier seul', async ({ page }) => {
    const state = await withRules(page, { rules: [] })
    await page.goto(SETTINGS)

    await expect(page.getByText('Aucune règle')).toBeVisible()
    const example = page.getByRole('button', {
      name: "Prévenir le responsable 2 jours avant l'échéance",
    })
    await example.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Ajouter une règle' })
    await expect(dialog.getByLabel('Nom', { exact: true })).toBeFocused()
    await expect(dialog).toContainText(
      "Quand l'échéance d'un ticket est dans 2 jours ou moins, prévenir le responsable du projet.",
    )
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).press('Enter')
    await expect(dialog).toHaveCount(0)

    expect(state.sent[`POST ${BASE}`]!.at(-1)).toEqual({
      name: "Prévenir le responsable 2 jours avant l'échéance",
      trigger: { type: 'issue.due', when: 'before', days: 2 },
      conditions: {},
      actions: [{ type: 'notify', to: 'lead', userId: null }],
    })
    await expect(
      page.getByRole('table', { name: "Règles d'automatisation du projet" }),
    ).toContainText("Prévenir le responsable 2 jours avant l'échéance")
  })

  test('crée une règle de zéro au clavier seul, avec deux actions remises dans l ordre', async ({
    page,
  }) => {
    const state = await withRules(page, { rules: [] })
    await page.goto(SETTINGS)

    const add = page.getByRole('button', { name: 'Ajouter une règle' })
    await add.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Ajouter une règle' })
    await expect(dialog.getByLabel('Nom', { exact: true })).toBeFocused()
    await page.keyboard.type('Livrer')
    await chooseByKeyboard(dialog.getByLabel('Quand'), 'Un ticket change de statut')
    await chooseByKeyboard(dialog.getByLabel('Vers le statut'), 'Terminé')
    await dialog.getByRole('checkbox', { name: 'Bug' }).press('Space')

    const first = dialog.getByRole('group', { name: 'Action 1' })
    await chooseByKeyboard(first.getByLabel('Qui'), "Personne (retirer l'attribution)")
    await dialog.getByRole('button', { name: 'Ajouter une action' }).press('Enter')
    const second = dialog.getByRole('group', { name: 'Action 2' })
    await chooseByKeyboard(second.getByLabel('Faire'), 'Ajouter une étiquette')
    await second.getByLabel('Étiquette').focus()
    await page.keyboard.type('livré')
    await dialog.getByRole('button', { name: "Monter l'action 2" }).press('Enter')
    await expect(dialog).toContainText(
      "Quand un ticket passe à « Terminé », si le type est « Bug », ajouter l'étiquette « livré » et assigner à personne.",
    )
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).press('Enter')
    await expect(dialog).toHaveCount(0)

    expect(state.sent[`POST ${BASE}`]!.at(-1)).toEqual({
      name: 'Livrer',
      trigger: { type: 'issue.transitioned', toStatusId: STATUS_IDS.done, toCategory: null },
      conditions: { typeIds: ['50000000-0000-4000-8000-000000000004'] },
      actions: [
        { type: 'label.add', label: 'livré' },
        { type: 'assign', to: 'nobody', userId: null },
      ],
    })
  })

  test('signale les champs à corriger avant tout envoi', async ({ page }) => {
    const state = await withRules(page, { rules: [] })
    await page.goto(SETTINGS)

    await page.getByRole('button', { name: 'Ajouter une règle' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter une règle' })
    const action = dialog.getByRole('group', { name: 'Action 1' })
    await action.getByLabel('Faire').selectOption({ label: 'Ajouter un commentaire' })
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()

    await expect(dialog.getByText('Saisissez le nom de la règle.')).toBeVisible()
    await expect(action.getByText('Saisissez le texte du commentaire.')).toBeVisible()
    expect(state.sent[`POST ${BASE}`]).toBeUndefined()
  })

  test('modifie, désactive, montre le journal et supprime', async ({ page }) => {
    const state = await withRules(page, {
      rules: seedRules(),
      runs: {
        [RULE_IDS.remind]: [
          {
            id: 'c0000000-0000-4000-8000-000000000003',
            at: '2026-12-09T11:00:00.000Z',
            issueKey: 'ALP-2',
            outcome: 'failed',
            reason: 'member_unavailable',
          },
          {
            id: 'c0000000-0000-4000-8000-000000000004',
            at: '2026-12-08T11:00:00.000Z',
            issueKey: 'ALP-1',
            outcome: 'ok',
            reason: null,
          },
        ],
      },
    })
    await page.goto(SETTINGS)

    const table = page.getByRole('table', { name: "Règles d'automatisation du projet" })
    const remind = table.getByRole('row', { name: /Relancer Sam/ })
    await expect(remind).toContainText('À corriger')
    await expect(remind).toContainText('Une personne de la règle ne peut plus être désignée')
    await expect(table.getByRole('row', { name: /Livrer/ })).not.toContainText('À corriger')

    await page.getByRole('button', { name: 'Modifier la règle Livrer' }).click()
    const edit = page.getByRole('dialog', { name: 'Modifier la règle' })
    await edit.getByLabel('Nom', { exact: true }).fill('Livrer et nettoyer')
    await edit.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(edit).toHaveCount(0)
    expect(state.sent[`PATCH ${BASE}/${RULE_IDS.deliver}`]!.at(-1)).toEqual({
      name: 'Livrer et nettoyer',
    })

    const toggle = table.getByRole('row', { name: /Livrer et nettoyer/ }).getByRole('switch')
    await toggle.press('Space')
    await expect(toggle).not.toBeChecked()
    expect(state.sent[`PUT ${BASE}/${RULE_IDS.deliver}/enabled`]!.at(-1)).toEqual({
      enabled: false,
    })

    await page.getByRole('button', { name: 'Actions de la règle Relancer Sam' }).click()
    await page.getByRole('menuitem', { name: 'Voir les exécutions' }).click()
    const runs = page.getByRole('dialog', { name: 'Exécutions de « Relancer Sam »' })
    await expect(runs.getByRole('row', { name: /ALP-2/ })).toContainText('Échouée')
    await expect(runs.getByRole('row', { name: /ALP-2/ })).toContainText(
      'La personne ne peut plus être désignée dans ce projet.',
    )
    await expect(runs.getByRole('row', { name: /ALP-1/ })).toContainText('Réussie')
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Actions de la règle Livrer et nettoyer' }).click()
    await page.getByRole('menuitem', { name: 'Supprimer' }).click()
    const removal = page.getByRole('alertdialog', {
      name: 'Supprimer la règle « Livrer et nettoyer » ?',
    })
    await removal.getByRole('button', { name: 'Supprimer' }).click()
    await expect(table.getByRole('row', { name: /Livrer et nettoyer/ })).toHaveCount(0)
    expect(state.rules.map((rule) => rule.id)).toEqual([RULE_IDS.remind])
  })

  test('la fiche d un ticket attribue à la règle ses changements et son commentaire', async ({
    page,
  }) => {
    const tickets = await installTicketScreens(page)
    const origin = { kind: 'rule' as const, rule: { id: RULE_IDS.deliver, name: 'Livrer' } }
    tickets.history[3] = [
      {
        id: '90000000-0000-4000-8000-000000000011',
        field: 'labels',
        before: [],
        after: ['livré'],
        actor: null,
        origin,
        createdAt: '2026-12-09T10:00:00.000Z',
      },
    ]
    tickets.comments[3] = [
      {
        id: 'a0000000-0000-4000-8000-000000000011',
        author: null,
        origin,
        body: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Livré, merci.' }] }],
        } as any,
        createdAt: '2026-12-09T10:00:00.000Z',
        editedAt: null,
      },
    ]
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets/3`)

    const comment = page.getByRole('article').filter({ hasText: 'Livré, merci.' })
    await expect(comment).toContainText('Automatisation : Livrer')
    await page.getByRole('tab', { name: 'Historique' }).click()
    await expect(
      page.getByRole('listitem').filter({ hasText: 'Automatisation : Livrer' }),
    ).toBeVisible()
    await expect(page.getByText('Un compte supprimé')).toHaveCount(0)
  })
})

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`règles d'automatisation à 360 px, thème ${colorScheme}`, () => {
    test.use({ viewport: { width: 360, height: 800 }, colorScheme })

    test('la liste, l éditeur et le journal tiennent dans la largeur', async ({ page }) => {
      await withRules(page, {
        rules: seedRules(),
        runs: { [RULE_IDS.remind]: [seedRules()[1]!.lastRun!] },
      })
      await page.goto(SETTINGS)
      const table = page.getByRole('table', { name: "Règles d'automatisation du projet" })
      await expect(table).toBeVisible()
      expect(await fitsWidth(page)).toBe(true)
      await table.scrollIntoViewIfNeeded()
      await settledSnap(page, `auto-list-${colorScheme}`)

      await page.getByRole('button', { name: 'Modifier la règle Relancer Sam' }).click()
      const editor = page.getByRole('dialog', { name: 'Modifier la règle' })
      await expect(editor.getByLabel('Nom', { exact: true })).toHaveValue('Relancer Sam')
      expect(await fitsWidth(page)).toBe(true)
      await settledSnap(page, `auto-editor-${colorScheme}`)
      await page.keyboard.press('Escape')
      await expect(editor).toHaveCount(0)

      await page.getByRole('button', { name: 'Actions de la règle Relancer Sam' }).click()
      await page.getByRole('menuitem', { name: 'Voir les exécutions' }).click()
      await expect(
        page.getByRole('dialog', { name: 'Exécutions de « Relancer Sam »' }),
      ).toBeVisible()
      expect(await fitsWidth(page)).toBe(true)
      await settledSnap(page, `auto-runs-${colorScheme}`)
    })

    test('l état vide et ses exemples tiennent dans la largeur', async ({ page }) => {
      await withRules(page, { rules: [] })
      await page.goto(SETTINGS)
      await expect(page.getByText('Aucune règle')).toBeVisible()
      expect(await fitsWidth(page)).toBe(true)
      await page
        .getByRole('button', { name: "Prévenir le responsable 2 jours avant l'échéance" })
        .scrollIntoViewIfNeeded()
      await settledSnap(page, `auto-empty-${colorScheme}`)
    })
  })
}
