/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Locator, Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import {
  installTemplatesApi,
  seedTemplates,
  type TemplatesApiState,
} from '@tests/e2e/support/templatesApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens, WORKER_PERMISSIONS } from '@tests/e2e/support/ticketsApi'
import { TYPE_IDS } from '@tests/e2e/support/ticketsData'

const SETTINGS = `/projets/${PROJECT_IDS.alpha}/parametres/modeles`
const TICKETS = `/projets/${PROJECT_IDS.alpha}/tickets`
const BASE = `/projects/${PROJECT_IDS.alpha}/issue-templates`
const ISSUES = `POST /projects/${PROJECT_IDS.alpha}/issues`
const ANOMALIE = 'a0000000-0000-4000-8000-000000000002'
const INCIDENT = 'a0000000-0000-4000-8000-000000000003'

const withTemplates = async (
  page: Page,
  over: Partial<TemplatesApiState> = { templates: seedTemplates() },
): Promise<{
  tickets: Awaited<ReturnType<typeof installTicketScreens>>
  templates: TemplatesApiState
}> => {
  const tickets = await installTicketScreens(page, [
    ...WORKER_PERMISSIONS,
    'project.templates.manage',
  ])

  return { tickets, templates: await installTemplatesApi(page, over) }
}

const openCreation = async (page: Page): Promise<Locator> => {
  await page.goto(TICKETS)
  await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()

  return page.getByRole('dialog', { name: 'Nouveau ticket' })
}

/** Capture une fois les animations d'entrée terminées : la feuille d'une boîte apparaît en fondu. */
const settledSnap = async (page: Page, name: string): Promise<void> => {
  await page.evaluate((): Promise<unknown> =>
    Promise.all(document.getAnimations().map((animation: Animation) => animation.finished)),
  )
  await snap(page, name)
}

const fitsWidth = (page: Page): Promise<boolean> =>
  page.evaluate((): boolean => document.documentElement.scrollWidth <= window.innerWidth)

test.describe('modèles de ticket : réglages', () => {
  test('crée, modifie, définit par défaut et supprime un modèle', async ({ page }) => {
    const { templates } = await withTemplates(page)
    await page.goto(SETTINGS)

    const table = page.getByRole('table', { name: 'Modèles de ticket du projet' })
    await expect(table.getByRole('row', { name: /Anomalie/ })).toContainText('Par défaut')
    await expect(table.getByRole('row', { name: /Incident/ })).not.toContainText('Par défaut')

    await page.getByRole('button', { name: 'Ajouter un modèle' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter un modèle' })
    await dialog.getByLabel('Nom').fill('Demande de support')
    await dialog.getByLabel('Type de ticket').selectOption({ label: 'Tâche' })
    await dialog.getByLabel('Début du titre').fill('[Support] ')
    await dialog.getByRole('textbox', { name: 'Description' }).click()
    await page.keyboard.type('Client concerné :')
    await dialog.getByLabel('Priorité').selectOption({ label: 'Basse' })
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(table.getByRole('row', { name: /Demande de support/ })).toBeVisible()
    const created = templates.sent[`POST ${BASE}`]!.at(-1) as Record<string, any>
    expect(created).toMatchObject({
      name: 'Demande de support',
      typeId: TYPE_IDS.task,
      titlePrefix: '[Support] ',
      priority: 'low',
      labels: [],
      isDefault: false,
    })
    expect(created['description'].content[0].content[0].text).toBe('Client concerné :')

    await page.getByRole('button', { name: 'Modifier le modèle Incident' }).click()
    const edit = page.getByRole('dialog', { name: 'Modifier le modèle' })
    await edit.getByLabel('Nom').fill('Incident de production')
    await edit.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(edit).toHaveCount(0)
    expect(templates.sent[`PATCH ${BASE}/${INCIDENT}`]!.at(-1)).toEqual({
      name: 'Incident de production',
    })

    await page.getByRole('button', { name: 'Actions du modèle Incident de production' }).click()
    await page.getByRole('menuitem', { name: 'Définir par défaut' }).click()
    await expect(table.getByRole('row', { name: /Incident de production/ })).toContainText(
      'Par défaut',
    )
    await expect(table.getByRole('row', { name: /Anomalie/ })).not.toContainText('Par défaut')

    await page.getByRole('button', { name: 'Actions du modèle Anomalie' }).click()
    await page.getByRole('menuitem', { name: 'Supprimer' }).click()
    const removal = page.getByRole('alertdialog', { name: 'Supprimer le modèle « Anomalie » ?' })
    await removal.getByRole('button', { name: 'Supprimer' }).click()
    await expect(table.getByRole('row', { name: /Anomalie/ })).toHaveCount(0)
    expect(templates.templates.map((template) => template.id)).not.toContain(ANOMALIE)
  })

  test('rend le focus au bouton qui a ouvert la boîte, et explique un projet sans modèle', async ({
    page,
  }) => {
    await withTemplates(page, { templates: [] })
    await page.goto(SETTINGS)

    await expect(page.getByText('Aucun modèle')).toBeVisible()
    const add = page.getByRole('button', { name: 'Ajouter un modèle' })
    await add.click()
    await page
      .getByRole('dialog', { name: 'Ajouter un modèle' })
      .getByRole('button', { name: 'Annuler' })
      .click()
    await expect(add).toBeFocused()
  })
})

test.describe('modèles de ticket : création', () => {
  test('applique le défaut du type à l ouverture puis celui du nouveau type', async ({ page }) => {
    await withTemplates(page)
    const dialog = await openCreation(page)

    await expect(dialog.getByLabel('Modèle')).toHaveValue('a0000000-0000-4000-8000-000000000001')
    await expect(dialog.getByLabel('Titre (obligatoire)')).toHaveValue('En tant que ')
    await expect(dialog.getByRole('textbox', { name: 'Description' })).toContainText(
      "Critères d'acceptation",
    )

    await dialog.getByLabel('Type').selectOption({ label: 'Bug' })
    await expect(dialog.getByLabel('Modèle')).toHaveValue(ANOMALIE)
    await expect(dialog.getByLabel('Titre (obligatoire)')).toHaveValue('[Bug] ')
    await expect(dialog.getByRole('textbox', { name: 'Description' })).toContainText(
      'Étapes pour reproduire',
    )
    await expect(dialog.getByLabel('Priorité')).toHaveValue('high')
    await expect(dialog.getByRole('button', { name: "Retirer l'étiquette qa" })).toBeVisible()
    await expect(dialog.getByText('Pour signaler un défaut reproductible')).toBeVisible()

    await dialog.getByLabel('Type').selectOption({ label: 'Tâche' })
    await expect(dialog.getByLabel('Modèle')).toHaveCount(0)
    await expect(dialog.getByLabel('Titre (obligatoire)')).toHaveValue('')
    await expect(dialog.getByLabel('Priorité')).toHaveValue('medium')
  })

  test('protège le contenu saisi au changement de modèle et envoie le corps attendu', async ({
    page,
  }) => {
    const { tickets } = await withTemplates(page)
    const dialog = await openCreation(page)
    await dialog.getByLabel('Type').selectOption({ label: 'Bug' })
    const title = dialog.getByLabel('Titre (obligatoire)')
    await expect(title).toHaveValue('[Bug] ')
    await title.fill('[Bug] Le panier se vide')

    // Au clavier, le choix du modèle a le focus quand la confirmation s'ouvre : il le retrouve à la fermeture.
    await dialog.getByLabel('Modèle').focus()
    await dialog.getByLabel('Modèle').selectOption({ label: 'Incident' })
    const confirm = page.getByRole('dialog', { name: 'Remplacer le contenu saisi ?' })
    await expect(confirm).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(confirm).toHaveCount(0)
    await expect(dialog).toBeVisible()
    await expect(title).toHaveValue('[Bug] Le panier se vide')
    await expect(dialog.getByLabel('Modèle')).toHaveValue(INCIDENT)
    await expect(dialog.getByRole('button', { name: "Retirer l'étiquette prod" })).toBeVisible()
    await expect(dialog.getByLabel('Priorité')).toHaveValue('medium')
    await expect(dialog.getByLabel('Modèle')).toBeFocused()

    await dialog.getByLabel('Modèle').selectOption({ label: 'Anomalie' })
    await confirm.getByRole('button', { name: 'Remplacer' }).click()
    await expect(title).toHaveValue('[Bug] ')
    await title.fill('[Bug] Le panier se vide')
    await dialog.getByLabel('Client (obligatoire)').fill('Société Exemple')
    await dialog.getByRole('button', { name: 'Créer le ticket' }).click()

    await expect(page).toHaveURL(/\/tickets\/5$/)
    const sent = tickets.sent[ISSUES]!.at(-1) as Record<string, any>
    expect(sent).toMatchObject({
      typeId: TYPE_IDS.bug,
      title: '[Bug] Le panier se vide',
      priority: 'high',
      labels: ['qa'],
    })
    expect(sent['description'].content[0].content[0].text).toBe('Étapes pour reproduire')
    expect(Object.keys(sent)).not.toContain('templateId')
  })

  test('sans modèle, ni choix ni contenu pré-rempli', async ({ page }) => {
    await withTemplates(page, { templates: [] })
    const dialog = await openCreation(page)

    await expect(dialog.getByLabel('Titre (obligatoire)')).toHaveValue('')
    await expect(dialog.getByLabel('Modèle')).toHaveCount(0)
  })

  test('une liste de modèles en échec laisse créer le ticket', async ({ page }) => {
    const { tickets } = await withTemplates(page, { templates: seedTemplates(), failList: true })
    const dialog = await openCreation(page)

    await dialog.getByLabel('Titre (obligatoire)').fill('Créé sans modèle')
    await expect(dialog.getByLabel('Modèle')).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Créer le ticket' }).click()

    await expect(page).toHaveURL(/\/tickets\/5$/)
    expect(tickets.sent[ISSUES]!.at(-1)).toMatchObject({ title: 'Créé sans modèle' })
  })
})

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`modèles de ticket à 360 px, thème ${colorScheme}`, () => {
    test.use({ viewport: { width: 360, height: 800 }, colorScheme })

    test('la liste, la boîte d édition et le choix du modèle tiennent dans la largeur', async ({
      page,
    }) => {
      await withTemplates(page)
      await page.goto(SETTINGS)
      await expect(page.getByRole('table', { name: 'Modèles de ticket du projet' })).toBeVisible()
      expect(await fitsWidth(page)).toBe(true)
      await settledSnap(page, `tpl-settings-${colorScheme}`)

      await page.getByRole('button', { name: 'Modifier le modèle Anomalie' }).click()
      const editor = page.getByRole('dialog', { name: 'Modifier le modèle' })
      await expect(editor.getByRole('toolbar', { name: 'Mise en forme' })).toBeVisible()
      expect(await fitsWidth(page)).toBe(true)
      await settledSnap(page, `tpl-editor-${colorScheme}`)
      await page.keyboard.press('Escape')

      const dialog = await openCreation(page)
      await dialog.getByLabel('Type').selectOption({ label: 'Bug' })
      await expect(dialog.getByLabel('Modèle')).toHaveValue(ANOMALIE)
      expect(await fitsWidth(page)).toBe(true)
      await settledSnap(page, `tpl-create-${colorScheme}`)

      await dialog.getByLabel('Titre (obligatoire)').fill('[Bug] Saisi')
      await dialog.getByLabel('Modèle').selectOption({ label: 'Incident' })
      await expect(page.getByRole('dialog', { name: 'Remplacer le contenu saisi ?' })).toBeVisible()
      expect(await fitsWidth(page)).toBe(true)
      await settledSnap(page, `tpl-confirm-${colorScheme}`)
    })
  })
}
