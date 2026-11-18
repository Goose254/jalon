import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'

test.describe('paramètres', () => {
  test('modifie le nom et le responsable, la clé reste en lecture seule', async ({ page }) => {
    const state = await installProjectsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/parametres`)

    await expect(page.getByLabel('Clé')).toHaveAttribute('readonly', '')
    await expect(page.getByText('elle ne change jamais')).toBeVisible()
    const save = page.getByRole('button', { name: 'Enregistrer' })
    await expect(save).toBeDisabled()

    await page.getByLabel('Nom').fill('Portail des équipes')
    await expect(save).toBeEnabled()
    await save.click()

    await expect(page.getByText('Les réglages sont enregistrés.')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Portail des équipes' })).toBeVisible()
    expect(state.sent[`PATCH /projects/${PROJECT_IDS.alpha}`]?.at(-1)).toEqual({
      name: 'Portail des équipes',
    })
  })

  test('archive après confirmation, puis restaure', async ({ page }) => {
    await installProjectsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/parametres`)

    await page.getByRole('button', { name: 'Archiver le projet' }).click()
    const confirm = page.getByRole('alertdialog', { name: 'Archiver « Refonte du portail » ?' })
    await confirm.getByRole('button', { name: 'Annuler' }).click()
    await expect(confirm).toHaveCount(0)
    await expect(page.getByText('Archivé', { exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: 'Archiver le projet' }).click()
    await confirm.getByRole('button', { name: 'Archiver' }).click()
    await expect(page.getByText('Archivé', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Restaurer le projet' }).click()
    await page
      .getByRole('dialog', { name: 'Restaurer « Refonte du portail » ?' })
      .getByRole('button', { name: 'Restaurer' })
      .click()
    await expect(page.getByText('Archivé', { exact: true })).toHaveCount(0)
  })
})

test.describe('membres', () => {
  test('liste les comptes et les groupes avec leurs marques', async ({ page }) => {
    await installProjectsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/membres`)

    const members = page.getByRole('table', { name: 'Membres du projet' })
    await expect(members.getByRole('row', { name: /Équipe design/ })).toContainText('4 personnes')
    await expect(members.getByRole('row', { name: /Lou Ancien/ })).toContainText('Inactif')
    await expect(members.getByRole('row', { name: /Noa Support/ })).toContainText('Auto-accordé')
    await expect(members.getByRole('row', { name: /Noa Support/ })).toContainText(
      "Un administrateur de l'instance s'est accordé ce rôle lui-même.",
    )
  })

  test('ajoute une personne puis un groupe, et refuse un doublon', async ({ page }) => {
    const state = await installProjectsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/membres`)

    await page.getByRole('button', { name: 'Ajouter un membre' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter un membre' })
    await dialog.getByRole('textbox', { name: 'Personne' }).fill('cam')
    await page.getByRole('option', { name: /Camille Laurent/ }).click()
    await dialog.getByLabel('Rôle').selectOption({ label: 'Lecteur' })
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('row', { name: /Camille Laurent/ })).toBeVisible()
    expect(state.sent[`POST /projects/${PROJECT_IDS.alpha}/members`]?.at(-1)).toMatchObject({
      principalType: 'user',
      role: 'r-viewer',
    })

    await page.getByRole('button', { name: 'Ajouter un membre' }).click()
    await dialog.locator('label', { hasText: 'Un groupe' }).click()
    await dialog.getByRole('textbox', { name: 'Groupe' }).fill('sup')
    await page.getByRole('option', { name: /Équipe support/ }).click()
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(page.getByRole('row', { name: /Équipe support/ })).toContainText('Groupe')

    await page.getByRole('button', { name: 'Ajouter un membre' }).click()
    await dialog.getByRole('textbox', { name: 'Personne' }).fill('cam')
    await page.getByRole('option', { name: /Camille Laurent/ }).click()
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog.getByRole('alert')).toContainText('a déjà un rôle sur ce projet')
  })

  test('désactive un rôle que la personne ne peut pas accorder, avec la raison', async ({
    page,
  }) => {
    await installProjectsApi(page, { ungrantable: ['project-admin'] })
    await page.goto(`/projets/${PROJECT_IDS.alpha}/membres`)

    await page.getByRole('button', { name: 'Ajouter un membre' }).click()
    const option = page
      .getByRole('dialog', { name: 'Ajouter un membre' })
      .getByRole('option', { name: "Administrateur du projet (droits que vous n'avez pas)" })
    await expect(option).toBeDisabled()
  })

  test('change un rôle dans la liste', async ({ page }) => {
    const state = await installProjectsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/membres`)

    await page.getByLabel('Rôle de Sam Durand').selectOption({ label: 'Chef de projet' })

    await expect(page.getByLabel('Rôle de Sam Durand')).toHaveValue('r-lead')
    expect(state.sent[`PATCH /projects/${PROJECT_IDS.alpha}/members/2`]?.at(-1)).toEqual({
      role: 'r-lead',
    })
  })

  test('retire un membre après confirmation, puis montre le refus du dernier administrateur', async ({
    page,
  }) => {
    await installProjectsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/membres`)

    await page.getByRole('button', { name: 'Retirer Sam Durand' }).click()
    const confirm = page.getByRole('alertdialog', { name: 'Retirer Sam Durand du projet ?' })
    await confirm.getByRole('button', { name: 'Retirer' }).click()
    await expect(page.getByRole('row', { name: /Sam Durand/ })).toHaveCount(0)

    await page.getByRole('button', { name: 'Retirer Noa Support' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Retirer' }).click()
    await expect(page.getByRole('row', { name: /Noa Support/ })).toHaveCount(0)

    await page.getByRole('button', { name: 'Retirer Ada Admin' }).click()
    const last = page.getByRole('alertdialog', { name: 'Retirer Ada Admin du projet ?' })
    await last.getByRole('button', { name: 'Retirer' }).click()
    await expect(last.getByRole('alert')).toContainText('dernier administrateur du projet')

    await page.keyboard.press('Escape')
    await expect(last).toHaveCount(0)
    await expect(page.getByRole('row', { name: /Ada Admin/ })).toBeVisible()
  })

  test('refuse de rétrograder le dernier administrateur', async ({ page }) => {
    await installProjectsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/membres`)
    await page.getByRole('button', { name: 'Retirer Noa Support' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Retirer' }).click()
    await expect(page.getByRole('row', { name: /Noa Support/ })).toHaveCount(0)

    await page.getByLabel('Rôle de Ada Admin').selectOption({ label: 'Membre' })

    await expect(page.getByRole('alert')).toContainText('dernier administrateur du projet')
    await expect(page.getByLabel('Rôle de Ada Admin')).toHaveValue('r-admin')
  })
})
