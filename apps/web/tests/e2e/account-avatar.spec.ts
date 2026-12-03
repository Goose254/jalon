import type { Page } from '@playwright/test'

import { mockAccountApi, type AccountApi } from '@tests/e2e/support/accountApi'
import { gradientPng, pngSize } from '@tests/e2e/support/avatarImages'
import { snap } from '@tests/e2e/support/evidence'
import { expect, test } from '@tests/e2e/support/test'

const PROFILE: string = '/compte/profil'

/** Choisit la sorte d'avatar par son libellé : le bouton radio du contrôle segmenté est masqué. */
const showKind = (page: Page, kind: 'Initiales' | 'Images' | 'Ma photo'): Promise<void> =>
  page.getByRole('radiogroup', { name: "Sorte d'avatar" }).getByText(kind, { exact: true }).click()

test.describe('avatar : images intégrées et photo', () => {
  test('choisit une image intégrée ; elle suit le thème et remplace les initiales dans la barre du haut', async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PROFILE)

    await showKind(page, 'Images')
    const group = page.getByRole('group', { name: "Image de l'application" })
    await expect(group.getByRole('radio')).toHaveCount(16)
    await snap(page, 'avatar-chooser-light')
    await group.getByRole('radio', { name: 'Orbite' }).click({ force: true })

    await expect(page.getByText('Image enregistrée.')).toBeVisible()
    expect(api.sent['PUT /account/avatar']).toEqual([{ preset: 'orbit' }])
    await expect(page.locator('header [data-preset="orbit"]')).toBeVisible()

    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto(PROFILE)
    await showKind(page, 'Images')
    await expect(page.getByRole('radio', { name: 'Orbite' })).toBeChecked()
    await snap(page, 'avatar-chooser-dark')
  })

  test('cadre une photo, la redessine en 256 pixels carrés et envoie ce rendu', async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PROFILE)

    await showKind(page, 'Ma photo')
    await page.getByLabel('Choisir une photo', { exact: true }).setInputFiles({
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: gradientPng(640, 400, [226, 80, 31]),
    })
    const dialog = page.getByRole('dialog', { name: 'Cadrer ma photo' })
    await expect(dialog).toBeVisible()
    await dialog.getByLabel('Zoom').fill('1.6')
    await dialog.getByRole('application', { name: 'Cadrage de la photo' }).press('ArrowRight')
    await snap(page, 'avatar-cropper')
    await dialog.getByRole('button', { name: 'Utiliser cette photo' }).click()

    await expect(page.getByText('Photo enregistrée.')).toBeVisible()
    expect(api.avatarImage).not.toBeNull()
    expect(pngSize(api.avatarImage as Buffer)).toEqual({ width: 256, height: 256 })
    await expect(page.getByRole('button', { name: 'Retirer ma photo' })).toBeVisible()
  })

  test("refuse un fichier d'un autre type avant tout envoi, et retire la photo", async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page)
    api.profile['avatar'] = { kind: 'image', version: 1 }
    await page.goto(PROFILE)

    await showKind(page, 'Ma photo')
    await page
      .getByLabel('Choisir une photo', { exact: true })
      .setInputFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') })
    await expect(page.getByText("Ce fichier n'est pas une image PNG, JPEG ou WebP.")).toBeVisible()
    expect(api.sent['PUT /account/avatar/image']).toBeUndefined()

    await page.getByRole('button', { name: 'Retirer ma photo' }).click()
    await expect(page.getByText('Photo retirée : vos initiales sont de retour.')).toBeVisible()
    expect(api.profile['avatar']).toEqual({ kind: 'initials' })
  })

  test('tient sur un téléphone, sans défilement horizontal', async ({ page }) => {
    await mockAccountApi(page)
    await page.setViewportSize({ width: 375, height: 720 })
    await page.goto(PROFILE)
    await showKind(page, 'Images')

    await expect(page.getByRole('radio', { name: 'Orbite' })).toBeAttached()
    const overflow: boolean = await page.evaluate(
      (): boolean => document.documentElement.scrollWidth > window.innerWidth,
    )
    expect(overflow).toBe(false)
  })
})
