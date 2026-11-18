import { expect as baseExpect, type Page } from '@playwright/test'

import { SPRINT_IDS } from '@tests/e2e/support/planningApi'
import { dragTo, drop, installBoardScreens } from '@tests/e2e/support/planningScreens'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { test } from '@tests/e2e/support/test'

const BACKLOG = `/projets/${PROJECT_IDS.alpha}/backlog`
const API = `/projects/${PROJECT_IDS.alpha}`
const RANK = `POST ${API}/issues/rank`

const group = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const row = (page: Page, key: string) => page.getByRole('listitem').filter({ hasText: key }).first()
const keys = async (page: Page, name: string): Promise<string[]> =>
  (await group(page, name).getByRole('listitem').allInnerTexts()).map(
    (text) => /ALP-\d+/.exec(text)![0],
  )

// Le serveur de développement compile chaque module à la première visite : les attentes sont plus larges.
const expect = baseExpect.configure({ timeout: 12_000 })

test.use({ viewport: { width: 1440, height: 1400 } })

test.describe('backlog sans sprints', () => {
  test('liste les tickets non terminés classés, avec les points et leur total', async ({
    page,
  }) => {
    await installBoardScreens(page)
    await page.goto(BACKLOG)

    await expect(page.getByRole('tab', { name: 'Backlog' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(page.getByRole('heading', { level: 3, name: 'Backlog' })).toBeVisible()
    await expect(group(page, 'Backlog')).toContainText('5 tickets, 11 points')
    expect(await keys(page, 'Backlog')).toEqual(['ALP-1', 'ALP-2', 'ALP-3', 'ALP-4', 'ALP-5'])
    await expect(page.getByRole('tab', { name: 'Tableau' })).toBeVisible()
    await expect(page.getByText('Les sprints sont désactivés')).toBeVisible()
  })

  test('classe par les boutons de la ligne et garde le focus sur le bouton', async ({ page }) => {
    const { planning } = await installBoardScreens(page)
    await page.goto(BACKLOG)

    const down = page.getByRole('button', { name: 'Descendre ALP-1' })
    await down.focus()
    await page.keyboard.press('Enter')
    await expect
      .poll(() => keys(page, 'Backlog'))
      .toEqual(['ALP-2', 'ALP-1', 'ALP-3', 'ALP-4', 'ALP-5'])
    expect(planning.sent[RANK]![0]).toMatchObject({
      issueId: planning.issues[0]!.id,
      version: 1,
      after: planning.issues[1]!.id,
    })
    await expect(down).toBeFocused()

    await page.getByRole('button', { name: 'Mettre ALP-4 en haut' }).click()
    await expect
      .poll(() => keys(page, 'Backlog'))
      .toEqual(['ALP-4', 'ALP-2', 'ALP-1', 'ALP-3', 'ALP-5'])
    expect(planning.sent[RANK]![1]).toMatchObject({ at: 'top' })

    await page.getByRole('button', { name: 'Mettre ALP-4 en bas' }).click()
    await expect
      .poll(() => keys(page, 'Backlog'))
      .toEqual(['ALP-2', 'ALP-1', 'ALP-3', 'ALP-5', 'ALP-4'])
    await page.getByRole('button', { name: 'Monter ALP-4' }).click()
    expect(planning.sent[RANK]![3]).toMatchObject({ before: planning.issues[4]!.id })
    await expect(page.getByRole('button', { name: 'Monter ALP-2' })).toBeDisabled()
  })

  test('classe en glissant une ligne', async ({ page }) => {
    const { planning } = await installBoardScreens(page)
    await page.goto(BACKLOG)

    await dragTo(page, row(page, 'ALP-4'), row(page, 'ALP-1'), 'top')
    await drop(page)

    await expect
      .poll(() => keys(page, 'Backlog'))
      .toEqual(['ALP-4', 'ALP-1', 'ALP-2', 'ALP-3', 'ALP-5'])
    expect(planning.sent[RANK]![0]).toMatchObject({
      issueId: planning.issues[3]!.id,
      before: planning.issues[0]!.id,
    })
  })

  test('remet la ligne et explique le refus du serveur', async ({ page }) => {
    const { planning } = await installBoardScreens(page)
    planning.moveFailure = { status: 403 }
    await page.goto(BACKLOG)

    await page.getByRole('button', { name: 'Descendre ALP-1' }).click()

    await expect(page.getByRole('alert')).toContainText(
      "Vous n'avez pas le droit de faire cela avec ALP-1",
    )
    await expect
      .poll(() => keys(page, 'Backlog'))
      .toEqual(['ALP-1', 'ALP-2', 'ALP-3', 'ALP-4', 'ALP-5'])
  })

  test('charge la suite groupe par groupe', async ({ page }) => {
    const { planning } = await installBoardScreens(page, { planning: { pageSize: 2 } })
    await page.goto(BACKLOG)

    await expect.poll(() => keys(page, 'Backlog')).toEqual(['ALP-1', 'ALP-2'])
    await expect(group(page, 'Backlog')).toContainText('2 affichés sur 5')
    await page.getByRole('button', { name: 'Charger plus' }).click()
    await expect.poll(() => keys(page, 'Backlog')).toEqual(['ALP-1', 'ALP-2', 'ALP-3', 'ALP-4'])
    await page.getByRole('button', { name: 'Charger plus' }).click()
    await expect.poll(() => keys(page, 'Backlog')).toHaveLength(5)
    await expect(page.getByRole('button', { name: 'Charger plus' })).toHaveCount(0)
    expect(planning.sent).toBeDefined()
  })

  test('sans le droit de classer, la liste est en lecture seule et le dit', async ({ page }) => {
    await installBoardScreens(page, { permissions: ['project.read'] })
    await page.goto(BACKLOG)

    await expect(page.getByText('la liste est en lecture seule')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Descendre ALP-1' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Prendre ALP-1 pour le classer' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Nouveau ticket' })).toHaveCount(0)
  })

  test('crée un ticket depuis le backlog', async ({ page }) => {
    await installBoardScreens(page)
    await page.goto(BACKLOG)

    await page.getByRole('button', { name: 'Nouveau ticket' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    await dialog.getByLabel('Titre (obligatoire)').fill('Tout nouveau ticket')
    await dialog.getByRole('button', { name: 'Créer le ticket' }).click()
    await expect(dialog).toBeHidden()
  })
})

test.describe('backlog avec sprints', () => {
  test('groupe les tickets : sprint actif, sprints planifiés, puis backlog', async ({ page }) => {
    await installBoardScreens(page, { sprints: true })
    await page.goto(BACKLOG)

    const headings = page.getByRole('heading', { level: 3 })
    await expect(headings.filter({ hasText: /^(Sprint \d|Backlog)/ })).toHaveText([
      'Sprint 1',
      'Sprint 2',
      'Backlog',
    ])
    await expect(group(page, 'Sprint 1')).toContainText('Actif')
    await expect(group(page, 'Sprint 1')).toContainText('du 9 novembre 2026 au 20 novembre 2026')
    await expect(group(page, 'Sprint 1')).toContainText('2 tickets, 4 points')
    await expect(group(page, 'Sprint 1')).toContainText('Livrer la connexion')
    await expect(group(page, 'Sprint 2')).toContainText('Planifié')
    await expect(group(page, 'Sprint 2')).toContainText('Sans dates')
    await expect(group(page, 'Backlog')).toContainText('2 tickets, 2 points')
  })

  test('planifie un ticket en le glissant dans un sprint, et le retire en le glissant au backlog', async ({
    page,
  }) => {
    const { planning } = await installBoardScreens(page, { sprints: true })
    await page.goto(BACKLOG)

    await dragTo(page, row(page, 'ALP-4'), row(page, 'ALP-2'), 'bottom')
    await drop(page)

    await expect.poll(() => keys(page, 'Sprint 2')).toEqual(['ALP-2', 'ALP-4'])
    expect(planning.sent[`POST ${API}/sprints/${SPRINT_IDS.two}/issues`]![0]).toEqual({
      issueIds: [planning.issues[3]!.id],
    })
    await expect
      .poll(() => planning.sent[RANK]?.[0])
      .toMatchObject({ after: planning.issues[1]!.id })
    await expect(group(page, 'Backlog')).toContainText('1 ticket,')

    await dragTo(page, row(page, 'ALP-4'), row(page, 'ALP-3'), 'top')
    await drop(page)
    await expect.poll(() => keys(page, 'Backlog')).toEqual(['ALP-4', 'ALP-3'])
    expect(planning.sent[`POST ${API}/sprints/${SPRINT_IDS.two}/issues/remove`]![0]).toEqual({
      issueIds: [planning.issues[3]!.id],
    })
  })

  test('déplace par le menu « Déplacer vers »', async ({ page }) => {
    const { planning } = await installBoardScreens(page, { sprints: true })
    await page.goto(BACKLOG)

    await page.getByRole('button', { name: 'Déplacer ALP-3 vers' }).click()
    await expect(page.getByRole('menuitem')).toHaveText([
      'Déplacer vers Sprint 1',
      'Déplacer vers Sprint 2',
    ])
    await page.getByRole('menuitem', { name: 'Déplacer vers Sprint 2' }).click()

    await expect.poll(() => keys(page, 'Sprint 2')).toEqual(['ALP-2', 'ALP-3'])
    expect(planning.sent[`POST ${API}/sprints/${SPRINT_IDS.two}/issues`]).toHaveLength(1)
    await expect(page.getByRole('button', { name: 'Prendre ALP-3 pour le classer' })).toBeFocused()
  })

  test('sans sprint.manage, ni gestion de sprint ni dépôt dans un autre groupe', async ({
    page,
  }) => {
    const { planning } = await installBoardScreens(page, {
      sprints: true,
      permissions: ['project.read', 'issue.edit.any'],
    })
    await page.goto(BACKLOG)

    await expect(page.getByRole('button', { name: 'Nouveau sprint' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Démarrer' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Déplacer ALP-3 vers' })).toHaveCount(0)
    await dragTo(page, row(page, 'ALP-4'), group(page, 'Sprint 2'))
    await drop(page)
    expect(planning.sent[`POST ${API}/sprints/${SPRINT_IDS.two}/issues`]).toBeUndefined()
    await expect(group(page, 'Sprint 2')).toBeVisible()
  })
})

test.describe('sprints', () => {
  test('crée un sprint, exige un nom et refuse un nom déjà pris', async ({ page }) => {
    const { planning } = await installBoardScreens(page, { sprints: true })
    await page.goto(BACKLOG)

    await page.getByRole('button', { name: 'Nouveau sprint' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau sprint' })
    await dialog.getByRole('button', { name: 'Créer' }).click()
    await expect(dialog.getByText('Donnez un nom au sprint.')).toBeVisible()

    await dialog.getByLabel('Nom').fill('Sprint 2')
    await dialog.getByRole('button', { name: 'Créer' }).click()
    await expect(dialog.getByText('Ce nom est déjà utilisé.')).toBeVisible()

    await dialog.getByLabel('Nom').fill('Sprint 3')
    await dialog.getByLabel('Objectif').fill('Préparer la recette')
    await dialog.getByLabel('Début').fill('2026-12-07')
    await dialog.getByLabel('Fin').fill('2026-12-04')
    await dialog.getByRole('button', { name: 'Créer' }).click()
    await expect(dialog.getByText('La fin doit venir après le début.')).toBeVisible()
    await dialog.getByLabel('Fin').fill('2026-12-18')
    await dialog.getByRole('button', { name: 'Créer' }).click()

    await expect(group(page, 'Sprint 3')).toContainText('Planifié')
    await expect(group(page, 'Sprint 3')).toContainText('Préparer la recette')
    expect(planning.sent[`POST ${API}/sprints`]!.at(-1)).toEqual({
      name: 'Sprint 3',
      goal: 'Préparer la recette',
      startDate: '2026-12-07',
      endDate: '2026-12-18',
    })
  })

  test('modifie un sprint', async ({ page }) => {
    const { planning } = await installBoardScreens(page, { sprints: true })
    await page.goto(BACKLOG)

    await page.getByRole('button', { name: 'Actions du sprint Sprint 2' }).click()
    await page.getByRole('menuitem', { name: 'Modifier Sprint 2' }).click()
    const dialog = page.getByRole('dialog', { name: 'Modifier le sprint' })
    await dialog.getByLabel('Nom').fill('Sprint 2 bis')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(group(page, 'Sprint 2 bis')).toBeVisible()
    expect(planning.sent[`PATCH ${API}/sprints/${SPRINT_IDS.two}`]![0]).toMatchObject({
      name: 'Sprint 2 bis',
    })
  })

  test("change l'ordre des sprints planifiés par le menu du sprint", async ({ page }) => {
    const { planning } = await installBoardScreens(page, { sprints: true })
    planning.sprints.push({
      ...planning.sprints[1]!,
      id: '90000000-0000-4000-8000-0000000000aa',
      name: 'Sprint 3',
      position: 3,
    })
    await page.goto(BACKLOG)
    const headings = page.getByRole('heading', { level: 3, name: /^Sprint [123]$/ })
    await expect(headings).toHaveText(['Sprint 1', 'Sprint 2', 'Sprint 3'])

    await page.getByRole('button', { name: 'Actions du sprint Sprint 3' }).click()
    await expect(page.getByRole('menuitem', { name: 'Descendre Sprint 3' })).toHaveCount(0)
    await page.getByRole('menuitem', { name: 'Monter Sprint 3' }).click()

    await expect(headings).toHaveText(['Sprint 1', 'Sprint 3', 'Sprint 2'])
    expect(planning.sent[`PUT ${API}/sprints/order`]![0]).toEqual({
      ids: ['90000000-0000-4000-8000-0000000000aa', SPRINT_IDS.two],
    })
  })

  test("démarre un sprint : refusé tant qu'un autre est actif, puis accepté", async ({ page }) => {
    const { planning } = await installBoardScreens(page, { sprints: true })
    await page.goto(BACKLOG)

    await group(page, 'Sprint 2').getByRole('button', { name: 'Démarrer' }).click()
    const dialog = page.getByRole('dialog', { name: 'Démarrer Sprint 2' })
    await expect(dialog.getByText('Le sprint « Sprint 1 » est déjà actif.')).toBeVisible()
    await dialog.getByLabel('Fin').fill('')
    await dialog.getByRole('button', { name: 'Démarrer' }).click()
    await expect(dialog.getByText('Cette date est obligatoire.')).toBeVisible()

    await dialog.getByLabel('Début').fill('2026-11-23')
    await dialog.getByLabel('Fin').fill('2026-12-04')
    await dialog.getByRole('button', { name: 'Démarrer' }).click()
    await expect(dialog.getByRole('alert')).toContainText('Un sprint est déjà actif sur ce projet')
    expect(planning.sent[`POST ${API}/sprints/${SPRINT_IDS.two}/start`]![0]).toEqual({
      startDate: '2026-11-23',
      endDate: '2026-12-04',
    })
    await dialog.getByRole('button', { name: 'Annuler' }).click()

    planning.sprints[0]!.state = 'closed'
    await page.reload()
    await group(page, 'Sprint 2').getByRole('button', { name: 'Démarrer' }).click()
    await page
      .getByRole('dialog', { name: 'Démarrer Sprint 2' })
      .getByRole('button', { name: 'Démarrer' })
      .click()
    await expect(group(page, 'Sprint 2')).toContainText('Actif')
  })

  test('termine un sprint : bilan, tickets non terminés envoyés dans un autre sprint', async ({
    page,
  }) => {
    const { planning } = await installBoardScreens(page, { sprints: true })
    planning.issues[0]!.status = {
      id: planning.issues[5]!.status.id,
      name: 'Terminé',
      category: 'done',
    }
    await page.goto(BACKLOG)

    await group(page, 'Sprint 1').getByRole('button', { name: 'Terminer' }).click()
    const dialog = page.getByRole('dialog', { name: 'Terminer Sprint 1' })
    await expect(dialog.getByText('Terminés', { exact: true })).toBeVisible()
    await expect(dialog).toContainText('1 ticket, 3 points')
    await expect(dialog).toContainText('1 ticket, 1 point')
    await expect(dialog.getByLabel('Destination des tickets non terminés')).toHaveValue('backlog')
    await dialog
      .getByLabel('Destination des tickets non terminés')
      .selectOption({ label: 'Sprint 2' })
    await dialog.getByRole('button', { name: 'Terminer le sprint' }).click()

    await expect(group(page, 'Sprint 1')).toHaveCount(0)
    await expect.poll(() => keys(page, 'Sprint 2')).toEqual(['ALP-2', 'ALP-5'])
    expect(planning.sent[`POST ${API}/sprints/${SPRINT_IDS.one}/complete`]![0]).toEqual({
      moveTo: SPRINT_IDS.two,
    })
    await expect(page.getByText('Sprints clos (2)')).toBeVisible()
  })

  test("affiche le rapport d'un sprint clos, dans un panneau", async ({ page }) => {
    await installBoardScreens(page, { sprints: true })
    await page.goto(BACKLOG)

    await expect(page.getByRole('button', { name: 'Rapport du sprint Sprint 0' })).toBeHidden()
    await page.getByText('Sprint clos (1)').click()
    await page.getByRole('button', { name: 'Rapport du sprint Sprint 0' }).click()

    const panel = page.getByRole('dialog', { name: 'Rapport de Sprint 0' })
    await expect(panel).toContainText('Engagés au démarrage')
    await expect(panel.getByText('Terminés', { exact: true })).toBeVisible()
    await expect(panel.getByRole('row', { name: /ALP-6/ })).toContainText('Terminé')
    await expect(panel.getByRole('row', { name: /ALP-5/ })).toContainText('Reporté')
  })

  test('supprime un sprint planifié : ses tickets retournent au backlog', async ({ page }) => {
    const { planning } = await installBoardScreens(page, { sprints: true })
    await page.goto(BACKLOG)

    await page.getByRole('button', { name: 'Actions du sprint Sprint 2' }).click()
    await page.getByRole('menuitem', { name: 'Supprimer Sprint 2' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Supprimer Sprint 2' })
    await expect(dialog).toContainText('retourne au backlog')
    await dialog.getByRole('button', { name: 'Supprimer' }).click()

    await expect(group(page, 'Sprint 2')).toHaveCount(0)
    await expect.poll(() => keys(page, 'Backlog')).toContain('ALP-2')
    expect(planning.sent[`DELETE ${API}/sprints/${SPRINT_IDS.two}`]).toBeUndefined()
  })

  test('désactive les sprints : refusé avec un sprint actif, expliqué', async ({ page }) => {
    const { planning } = await installBoardScreens(page, { sprints: true })
    await page.goto(BACKLOG)

    await page.getByRole('button', { name: 'Désactiver les sprints' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Désactiver les sprints' })
    await expect(dialog).toContainText('Un sprint est actif')
    await dialog.getByRole('button', { name: 'Désactiver' }).click()
    await expect(dialog.getByRole('alert')).toContainText(
      'les sprints ne peuvent pas être désactivés',
    )
    expect(planning.sent[`PUT ${API}/sprints/enabled`]![0]).toEqual({ enabled: false })
    await dialog.getByRole('button', { name: 'Annuler' }).click()
    await expect(group(page, 'Sprint 1')).toBeVisible()
  })

  test("active les sprints sur un projet qui n'en a pas", async ({ page }) => {
    const { planning } = await installBoardScreens(page)
    await page.goto(BACKLOG)

    await page.getByRole('button', { name: 'Activer les sprints' }).click()
    const dialog = page.getByRole('dialog', { name: 'Activer les sprints' })
    await expect(dialog).toContainText('le tableau ne montre plus que les tickets du sprint actif')
    await dialog.getByRole('button', { name: 'Activer' }).click()

    await expect(page.getByRole('button', { name: 'Nouveau sprint' })).toBeVisible()
    expect(planning.sent[`PUT ${API}/sprints/enabled`]![0]).toEqual({ enabled: true })
  })
})
