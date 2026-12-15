import type { Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installGuestSpace, outsideGuestSurface } from '@tests/e2e/support/guestsApi'
import { expect, test } from '@tests/e2e/support/test'

/** Capture une fois les animations d'entrée terminées. */
const settledSnap = async (page: Page, name: string): Promise<void> => {
  await page.evaluate((): Promise<unknown> =>
    Promise.allSettled(document.getAnimations().map((animation: Animation) => animation.finished)),
  )
  await snap(page, name)
}

const fitsWidth = (page: Page): Promise<boolean> =>
  page.evaluate((): boolean => document.documentElement.scrollWidth <= window.innerWidth)

test.describe('espace invité', () => {
  test("parcourt les écrans sans appeler aucune route hors de la surface de l'invité", async ({
    page,
  }) => {
    const state = await installGuestSpace(page)
    await page.goto('/espace-invite')

    await expect(page.getByRole('heading', { name: 'Partagé avec vous' })).toBeVisible()
    await page.getByRole('link', { name: /Page de connexion/ }).click()
    await expect(page.getByRole('heading', { name: 'Page de connexion' })).toBeVisible()
    await expect(page.getByText('@Sam Durand relit ALP-1, voir page interne.')).toBeVisible()
    await expect(page.getByText('La maquette est prête')).toBeVisible()
    await expect(page.locator('a[href*="/projets/"], a[href*="/espaces/"]')).toHaveCount(0)

    await page
      .getByRole('textbox', { name: 'Ajouter un commentaire' })
      .fill('Validé de notre côté.')
    await page.getByRole('button', { name: 'Envoyer' }).click()
    await expect(page.getByText('Validé de notre côté.')).toBeVisible()
    expect(state.sent['POST /api/guest/tickets/share-ticket/comments']).toEqual([
      { text: 'Validé de notre côté.' },
    ])

    await page.getByRole('link', { name: 'Partagé avec vous' }).first().click()
    await page.getByRole('link', { name: /Guide de lancement/ }).click()
    await expect(page.getByRole('heading', { name: 'Guide de lancement' })).toBeVisible()
    await expect(page.getByText('Le lancement se fait en trois étapes.')).toBeVisible()

    await page.getByRole('link', { name: 'Mon compte' }).click()
    await expect(page.getByRole('heading', { name: 'Mon compte' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Sessions actives' })).toBeVisible()
    await page.getByLabel('Recevoir les courriels').click({ force: true })
    await expect.poll(() => state.emails).toBe(false)

    expect(outsideGuestSurface(state)).toEqual([])
    expect(state.requests).not.toContain('GET /api/auth/me')
    expect(state.requests).not.toContain('GET /api/instance')

    await page.getByRole('button', { name: 'Se déconnecter' }).click()
    await expect(page).toHaveURL(/\/connexion$/)
    expect(state.requests).toContain('POST /api/auth/logout')
  })

  test("mène un invité qui ouvre l'espace des membres vers le sien", async ({ page }) => {
    const state = await installGuestSpace(page)
    await page.goto('/projets')

    await expect(page).toHaveURL(/\/espace-invite$/)
    await expect(page.getByRole('heading', { name: 'Partagé avec vous' })).toBeVisible()
    // La redirection part du premier refus `guest_only` reçu par l'espace des membres, quel qu'il soit.
    expect(
      state.requests.some((request: string): boolean =>
        ['GET /api/auth/me', 'GET /api/instance'].includes(request),
      ),
    ).toBe(true)
  })

  test('montre un état vide, en anglais, sur un écran de 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 })
    await installGuestSpace(page, { items: [], language: 'en' })
    await page.goto('/espace-invite')

    await expect(page.getByText('Nothing is shared with you yet')).toBeVisible()
    await expect(page.getByRole('link', { name: 'My account' })).toBeVisible()
    expect(await fitsWidth(page)).toBe(true)
    await settledSnap(page, 'guest-empty-en-360')
  })

  for (const scheme of ['light', 'dark'] as const) {
    test(`captures de l'espace invité (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await installGuestSpace(page)
      await page.goto('/espace-invite')
      await expect(page.getByRole('link', { name: /Guide de lancement/ })).toBeVisible()
      await settledSnap(page, `guest-items-${scheme}`)

      await page.goto('/espace-invite/tickets/share-ticket')
      await expect(page.getByText('La maquette est prête')).toBeVisible()
      await settledSnap(page, `guest-ticket-${scheme}`)

      await page.setViewportSize({ width: 360, height: 900 })
      expect(await fitsWidth(page)).toBe(true)
      await settledSnap(page, `guest-ticket-360-${scheme}`)

      await page.goto('/espace-invite/pages/share-page')
      await expect(page.getByText('Le lancement se fait en trois étapes.')).toBeVisible()
      expect(await fitsWidth(page)).toBe(true)
      await settledSnap(page, `guest-page-360-${scheme}`)

      await page.setViewportSize({ width: 1280, height: 900 })
      await page.goto('/espace-invite/compte')
      await expect(page.getByRole('heading', { name: 'Sessions actives' })).toBeVisible()
      await settledSnap(page, `guest-account-${scheme}`)
    })
  }
})
