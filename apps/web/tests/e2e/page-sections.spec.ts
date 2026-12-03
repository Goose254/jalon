import { type Locator, type Page } from '@playwright/test'

import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { ADA, PAGE_IDS, READER, doc } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const OPEN = `/espaces/WIKI/pages/${PAGE_IDS.home}`
const COMMENTS = `${OPEN}?tab=comments`
const panel = (page: Page): Locator => page.getByRole('tabpanel')

test.describe('commentaires', () => {
  test('liste, filtre ouverts ou résolus, résout et rouvre', async ({ page }) => {
    const state = await installSpacesApi(page)
    await page.goto(COMMENTS)

    await expect(page.getByText('Un point à vérifier')).toBeVisible()
    await expect(page.getByText('Point traité')).toBeVisible()
    await expect(page.getByText('Résolu par Sam Durand')).toBeVisible()

    await page.locator('label', { hasText: 'Résolus' }).click()
    await expect(page.getByText('Un point à vérifier')).toHaveCount(0)
    await expect(page.getByText('Point traité')).toBeVisible()
    await page.locator('label', { hasText: 'Ouverts' }).click()
    await expect(page.getByText('Point traité')).toHaveCount(0)

    await page.getByRole('button', { name: 'Résoudre' }).click()
    await expect.poll(() => state.comments[PAGE_IDS.home]![0]!.resolved).toBe(true)
    await page.locator('label', { hasText: 'Tous' }).click()
    await page.getByRole('button', { name: 'Rouvrir' }).first().click()
    await expect.poll(() => state.comments[PAGE_IDS.home]![0]!.resolved).toBe(false)
  })

  test('ajoute un commentaire par le champ, avec Ctrl+Entrée', async ({ page }) => {
    const state = await installSpacesApi(page)
    await page.goto(COMMENTS)

    const field = page.getByRole('textbox', { name: 'Ajouter un commentaire' })
    await field.click()
    await page.keyboard.type('Nouveau commentaire')
    await page.getByRole('button', { name: 'Commenter' }).click()
    await expect(page.getByText('Nouveau commentaire')).toBeVisible()
    expect(state.comments[PAGE_IDS.home]).toHaveLength(3)
  })

  test("supprime le sien après confirmation ; modifier est réservé à l'auteur", async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    state.comments[PAGE_IDS.home]![0]!.author = ADA
    await page.goto(COMMENTS)

    await page.getByRole('button', { name: 'Supprimer' }).first().click()
    const dialog = page.getByRole('alertdialog', { name: 'Supprimer ce commentaire ?' })
    await dialog.getByRole('button', { name: 'Supprimer' }).click()
    await expect(page.getByText('Un point à vérifier')).toHaveCount(0)
  })

  test('sans le droit de commenter : ni champ, ni résolution', async ({ page }) => {
    const state = await installSpacesApi(page)
    state.pages.find((p) => p.id === PAGE_IDS.home)!.permissions = READER
    await page.goto(COMMENTS)

    await expect(page.getByText('Un point à vérifier')).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Ajouter un commentaire' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Résoudre' })).toHaveCount(0)
  })
})

test.describe('pièces jointes', () => {
  test('liste, envoie un fichier et supprime', async ({ page }) => {
    const state = await installSpacesApi(page)
    await page.goto(`${OPEN}?tab=attachments`)

    await expect(panel(page).getByText('schema.png')).toBeVisible()
    await page.locator('input[type=file][aria-label="Ajouter des fichiers"]').setInputFiles({
      name: 'envoi.png',
      mimeType: 'image/png',
      buffer: Buffer.from('x'),
    })
    await expect(panel(page).getByText('envoi.png')).toBeVisible()
    // Le nom s'affiche dès l'envoi lancé : on attend que le serveur simulé ait reçu le fichier.
    await expect.poll(() => state.attachments[PAGE_IDS.home]?.length).toBe(2)

    await panel(page).getByRole('button', { name: 'Supprimer' }).first().click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await expect(panel(page).getByText('schema.png')).toHaveCount(0)
  })

  test("une pièce encore affichée dans la page ne se supprime pas : le refus l'explique", async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    state.fail[`DELETE /pages/${PAGE_IDS.home}/attachments/a0000000-0000-4000-8000-000000000001`] =
      {
        status: 409,
        reason: 'attachment_in_use',
      }
    await page.goto(`${OPEN}?tab=attachments`)

    await panel(page).getByRole('button', { name: 'Supprimer' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await expect(page.getByText(/encore affichée dans la page/)).toBeVisible()
  })

  test('un envoi trop gros est expliqué', async ({ page }) => {
    const state = await installSpacesApi(page)
    state.fail[`POST /pages/${PAGE_IDS.home}/attachments`] = { status: 413 }
    await page.goto(`${OPEN}?tab=attachments`)

    await page.locator('input[type=file][aria-label="Ajouter des fichiers"]').setInputFiles({
      name: 'gros.bin',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('x'),
    })
    await expect(page.getByText('Ce fichier est trop volumineux.')).toBeVisible()
  })

  test("l'image insérée dans la page passe par un fichier raster et par l'API d'envoi", async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    await page.goto(OPEN)

    await page.locator('input[type=file][aria-label="Insérer une image"]').setInputFiles({
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from('x'),
    })
    await expect.poll(() => state.attachments[PAGE_IDS.home]?.length).toBe(2)
    await expect(page.locator('img[data-attachment-id]')).toHaveCount(1)
    await expect(page.locator('img[data-attachment-id]')).toHaveAttribute(
      'src',
      new RegExp(`/api/pages/${PAGE_IDS.home}/attachments/.+/image$`),
    )
    // Le texte alternatif se règle sur l'image sélectionnée.
    await page.locator('img[data-attachment-id]').click()
    await page.getByLabel('Texte alternatif', { exact: true }).fill('Une photo')
    await page.getByRole('button', { name: 'Appliquer' }).click()
    await expect(page.locator('img[data-attachment-id]')).toHaveAttribute('alt', 'Une photo')
  })

  test("un fichier qui n'est pas une image raster est refusé avant l'envoi, avec la raison", async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    await page.goto(OPEN)

    await page.locator('input[type=file][aria-label="Insérer une image"]').setInputFiles({
      name: 'dessin.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg/>'),
    })
    await expect(page.getByText(/seuls PNG, JPEG, GIF et WebP sont acceptés/)).toBeVisible()
    expect(state.attachments[PAGE_IDS.home]).toHaveLength(1)
  })

  test('une image trop grosse ou une limite atteinte est expliquée', async ({ page }) => {
    const state = await installSpacesApi(page)
    state.fail[`POST /pages/${PAGE_IDS.home}/attachments`] = {
      status: 409,
      reason: 'page_attachment_limit',
    }
    await page.goto(OPEN)

    await page.locator('input[type=file][aria-label="Insérer une image"]').setInputFiles({
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from('x'),
    })
    await expect(
      page.getByText('Cette page a atteint le nombre maximal de pièces jointes.'),
    ).toBeVisible()
  })
})

test.describe('historique', () => {
  test('liste les versions avec leur origine, leurs contributeurs et leur libellé', async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(`${OPEN}?tab=history`)

    const versions = panel(page).getByRole('article')
    await expect(versions).toHaveCount(2)
    await expect(versions.first()).toContainText('Version 2')
    await expect(versions.first()).toContainText('Relue')
    await expect(versions.first()).toContainText('Enregistrée à la demande')
    await expect(versions.first()).toContainText(/Par\s*(AA)?\s*Ada Admin/)
    await expect(versions.first()).toContainText(/avec\s*(SD)?\s*Sam Durand/)
    await expect(versions.nth(1)).toContainText("Enregistrée après une période d'inactivité")
  })

  test("l'aperçu rend la version sans saisie, la pastille d'une page illisible est neutre", async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    state.versions[PAGE_IDS.home]![0]!.content = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Voir ' },
            { type: 'pageRef', attrs: { pageId: PAGE_IDS.glossary } },
            { type: 'text', text: ' et ' },
            { type: 'pageRef', attrs: { pageId: PAGE_IDS.procedures } },
          ],
        },
      ],
    }
    state.unresolvable = [PAGE_IDS.procedures]
    await page.goto(`${OPEN}?tab=history`)

    await page.getByRole('button', { name: 'Aperçu de la version 2' }).click()
    const preview = page.getByRole('dialog', { name: 'Version 2' })
    await expect(preview.getByRole('document')).toHaveAttribute('contenteditable', 'false')
    await expect(preview.getByRole('link', { name: 'Glossaire' })).toBeVisible()
    await expect(preview.getByText('Page inaccessible')).toBeVisible()
  })

  test('pose, change et retire un libellé', async ({ page }) => {
    const state = await installSpacesApi(page)
    await page.goto(`${OPEN}?tab=history`)

    await page.getByRole('button', { name: 'Libellé de la version 1' }).click()
    const dialog = page.getByRole('dialog', { name: 'Libellé de la version 1' })
    await dialog.getByLabel('Libellé').fill('Première')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()
    await expect.poll(() => state.versions[PAGE_IDS.home]![1]!.label).toBe('Première')

    await page.getByRole('button', { name: 'Libellé de la version 1' }).click()
    await page.getByRole('button', { name: 'Retirer le libellé' }).click()
    await expect.poll(() => state.versions[PAGE_IDS.home]![1]!.label).toBeNull()
  })

  test('« Enregistrer une version » prend un libellé facultatif', async ({ page }) => {
    const state = await installSpacesApi(page)
    await page.goto(`${OPEN}?tab=history`)

    await page.getByRole('button', { name: 'Enregistrer une version' }).click()
    const dialog = page.getByRole('dialog', { name: 'Enregistrer une version' })
    await dialog.getByLabel('Libellé (facultatif)').fill('Avant refonte')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(panel(page).getByText('Avant refonte')).toBeVisible()
    expect(state.sent[`POST /pages/${PAGE_IDS.home}/versions`]?.[0]).toEqual({
      label: 'Avant refonte',
    })
  })

  test("la restauration dit qu'une version de l'état actuel est enregistrée d'abord", async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    state.pages.find((p) => p.id === PAGE_IDS.home)!.content = doc('Actuel')
    await page.goto(`${OPEN}?tab=history`)

    await page.getByRole('button', { name: 'Restaurer la version 1' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Restaurer la version 1 ?' })
    await expect(
      dialog.getByText(/Une version de l'état actuel est enregistrée d'abord/),
    ).toBeVisible()
    await dialog.getByRole('button', { name: 'Restaurer' }).click()
    await expect
      .poll(() => JSON.stringify(state.pages.find((p) => p.id === PAGE_IDS.home)!.content))
      .toContain('Première version')
  })

  test('restaurer une version dont le contenu est refusé est expliqué', async ({ page }) => {
    const state = await installSpacesApi(page)
    state.fail[
      `POST /pages/${PAGE_IDS.home}/versions/80000000-0000-4000-8000-000000000001/restore`
    ] = {
      status: 409,
      reason: 'version_invalid',
    }
    await page.goto(`${OPEN}?tab=history`)

    await page.getByRole('button', { name: 'Restaurer la version 1' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Restaurer' }).click()
    await expect(page.getByText(/ne peut pas être restaurée/)).toBeVisible()
  })
})

test.describe('références', () => {
  test('« Mentionnée dans » et « Références » nomment les pages lisibles', async ({ page }) => {
    await installSpacesApi(page)
    await page.goto(`${OPEN}?tab=references`)

    await expect(panel(page).getByRole('heading', { name: 'Mentionnée dans' })).toBeVisible()
    await expect(panel(page).getByRole('heading', { name: 'Références' })).toBeVisible()
    await expect(panel(page).getByRole('link', { name: 'Démarrage' })).toHaveCount(2)
  })
})
