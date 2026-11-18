import { type Page } from '@playwright/test'

import { AUTHZ_IDS, installAuthzApi } from '@tests/e2e/support/authzApi'
import { expect, test } from '@tests/e2e/support/test'

const openProjectRole = async (page: Page, name: string): Promise<void> => {
  await page.goto('/administration/roles')
  await page.getByRole('tab', { name: 'Rôles de projet' }).click()
  await page.getByRole('row', { name: new RegExp(name) }).click()
}

test.describe('administration des rôles', () => {
  test('duplique un rôle système, coche une clé, lit le résumé et enregistre', async ({ page }) => {
    const state = await installAuthzApi(page)
    await openProjectRole(page, 'Lecteur')

    const panel = page.getByRole('dialog', { name: 'Éditeur de rôle' })
    await expect(panel.getByText(/Rôle système/)).toBeVisible()
    await expect(panel.getByRole('checkbox', { name: /Consulter le projet/ })).toBeDisabled()

    await panel.getByRole('button', { name: 'Dupliquer' }).click()
    const dialog = page.getByRole('dialog', { name: 'Dupliquer le rôle' })
    await expect(dialog.getByLabel('Nom du rôle')).toHaveValue('Lecteur (copie)')
    await dialog.getByLabel('Nom du rôle').fill('Lecteur actif')
    await dialog.getByRole('button', { name: 'Créer le rôle' }).click()

    const editor = page.getByRole('dialog', { name: 'Éditeur de rôle' })
    await expect(editor.getByLabel('Nom du rôle')).toHaveValue('Lecteur actif')
    const tickets = editor.getByRole('group', { name: /Tickets/ })
    // Le total suit le catalogue des permissions : seul le nombre de cases cochées est vérifié.
    await expect(tickets).toContainText(/(^|\D)0 sur \d+/)
    await tickets.getByRole('checkbox', { name: /Créer des tickets/ }).check()
    await expect(tickets).toContainText(/(^|\D)1 sur \d+/)

    const summary = editor.getByRole('region', { name: 'Changements à enregistrer' })
    await expect(summary).toContainText('Permission ajoutée')
    await expect(summary).toContainText('Créer des tickets')
    await expect(editor.getByText(/ne touche personne/)).toBeVisible()

    await editor.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(editor.getByText('Rôle enregistré.')).toBeVisible()
    const saved = state.bodies.find((call) => call.method === 'PATCH')
    expect(saved?.body).toEqual({ keys: ['project.read', 'issue.create'] })
  })

  test("dit plainement qu'une clé non détenue est refusée (403)", async ({ page }) => {
    await installAuthzApi(page, { forbidRoleSave: true })
    await openProjectRole(page, 'Relecteur')

    const editor = page.getByRole('dialog', { name: 'Éditeur de rôle' })
    await editor.getByRole('checkbox', { name: /Gérer les sprints/ }).check()
    await editor.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(editor.getByRole('alert')).toContainText("vous essayez d'ajouter une permission")
  })

  test('refuse de supprimer un rôle encore accordé (409 role_in_use)', async ({ page }) => {
    await installAuthzApi(page)
    await openProjectRole(page, 'Relecteur')

    await page.getByRole('button', { name: 'Supprimer le rôle' }).click()
    const dialog = page.getByRole('alertdialog', { name: /Supprimer le rôle Relecteur/ })
    await dialog.getByRole('button', { name: 'Supprimer' }).click()

    await expect(dialog.getByRole('alert')).toContainText('encore accordé')
  })

  test('garde la fermeture quand des changements ne sont pas enregistrés', async ({ page }) => {
    await installAuthzApi(page)
    await openProjectRole(page, 'Relecteur')

    const editor = page.getByRole('dialog', { name: 'Éditeur de rôle' })
    await editor.getByRole('checkbox', { name: /Gérer les sprints/ }).check()
    await page.keyboard.press('Escape')

    const guard = page.getByRole('alertdialog', { name: 'Abandonner les modifications ?' })
    await expect(guard).toBeVisible()
    await guard.getByRole('button', { name: "Continuer l'édition" }).click()
    await expect(editor).toBeVisible()

    await page.keyboard.press('Escape')
    await page.getByRole('alertdialog').getByRole('button', { name: 'Abandonner' }).click()
    await expect(editor).toHaveCount(0)
  })
})

test.describe('administration des groupes', () => {
  test('crée un groupe, ajoute puis retire un membre', async ({ page }) => {
    await installAuthzApi(page)
    await page.goto('/administration/groupes')

    await page.getByRole('button', { name: 'Nouveau groupe' }).click()
    await page
      .getByRole('dialog', { name: 'Nouveau groupe' })
      .getByLabel('Nom du groupe')
      .fill('Support')
    await page
      .getByRole('dialog', { name: 'Nouveau groupe' })
      .getByRole('button', { name: 'Créer le groupe' })
      .click()

    const panel = page.getByRole('dialog', { name: 'Détail du groupe' })
    await expect(panel.getByRole('heading', { name: 'Support' })).toBeVisible()
    await panel.getByLabel('Personne').fill('Lou')
    await page.getByRole('option', { name: /Lou Martin/ }).click()
    await panel.getByRole('button', { name: 'Ajouter au groupe' }).click()

    const row = panel.getByRole('row', { name: /Lou Martin/ })
    await expect(row).toBeVisible()
    await row.getByRole('button', { name: 'Retirer Lou Martin du groupe' }).click()
    await expect(panel.getByRole('row', { name: /Lou Martin/ })).toHaveCount(0)
  })

  test('explique le refus quand on retire le dernier administrateur', async ({ page }) => {
    await installAuthzApi(page)
    await page.goto('/administration/groupes')

    await page.getByRole('row', { name: /Administrateurs/ }).click()
    const panel = page.getByRole('dialog', { name: 'Détail du groupe' })
    await panel.getByRole('button', { name: 'Retirer Ada Admin du groupe' }).click()

    await expect(panel.getByRole('alert')).toContainText('dernier administrateur')
    await expect(panel.getByRole('row', { name: /Ada Admin/ })).toBeVisible()
  })
})

test.describe("accords d'instance", () => {
  test('accorde un rôle à un groupe puis le retire', async ({ page }) => {
    const state = await installAuthzApi(page)
    await page.goto('/administration/accords')

    const table = page.getByRole('table', { name: "Rôles d'instance accordés" })
    await expect(table.getByRole('row', { name: /Administrateurs/ })).toContainText('1 membre')

    await page.getByRole('button', { name: 'Accorder un rôle' }).click()
    const dialog = page.getByRole('dialog', { name: "Accorder un rôle d'instance" })
    await dialog.locator('label', { hasText: 'Un groupe' }).click()
    await dialog.getByLabel('Groupe', { exact: true }).fill('Equipe')
    await page.getByRole('option', { name: /Equipe projet/ }).click()
    await dialog.getByLabel("Rôle d'instance").selectOption({ label: 'Créateur de projets' })
    await dialog.getByRole('button', { name: 'Accorder' }).click()

    const added = table.getByRole('row', { name: /Equipe projet/ })
    await expect(added).toContainText('Créateur de projets')
    expect(state.bodies.find((call) => call.method === 'POST')?.body).toMatchObject({
      principalType: 'group',
      principalId: AUTHZ_IDS.team,
    })

    await added.getByRole('button', { name: /Retirer le rôle Créateur de projets/ }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Retirer' }).click()
    await expect(table.getByRole('row', { name: /Equipe projet/ })).toHaveCount(0)
  })
})

test.describe("projets de l'instance", () => {
  test("s'accorde l'accès avec l'avertissement d'audit et mène au projet", async ({ page }) => {
    await installAuthzApi(page)
    await page.goto('/administration/projets')

    await expect(page.getByText(/Leur contenu n'est pas visible d'ici/)).toBeVisible()
    await page.getByRole('button', { name: "M'accorder l'accès au projet Projet Alpha" }).click()
    const dialog = page.getByRole('dialog', { name: "M'accorder l'accès au projet ALPHA" })
    await expect(dialog.getByRole('status')).toContainText("journal d'audit")
    await dialog.getByLabel('Rôle sur le projet').selectOption({ label: 'Membre' })
    await dialog.getByRole('button', { name: "M'accorder l'accès" }).click()

    await expect(dialog.getByText(/vous tenez maintenant le rôle Membre/)).toBeVisible()
    await expect(dialog.getByRole('link', { name: 'Ouvrir le projet ALPHA' })).toHaveAttribute(
      'href',
      `/projets/${AUTHZ_IDS.project}/tickets`,
    )
  })
})
