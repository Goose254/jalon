import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

const TICKET = `/projets/${PROJECT_IDS.alpha}/tickets/3`

test.describe('colonne latérale : boutons « Modifier », pointeur précis', () => {
  test('cachés au repos, visibles au survol et au focus clavier', async ({ page }) => {
    await installTicketScreens(page)
    await page.goto(TICKET)

    const edit = page.getByRole('button', { name: 'Modifier : Responsable' })
    await expect(edit).toHaveCSS('opacity', '0')

    await page.locator('dd', { has: edit }).hover()
    await expect(edit).toHaveCSS('opacity', '1')

    await page.mouse.move(0, 0)
    await expect(edit).toHaveCSS('opacity', '0')

    await edit.focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    await expect(edit).toBeFocused()
    await expect(edit).toHaveCSS('opacity', '1')
  })

  test('atteignables à la tabulation, sans survol', async ({ page }) => {
    await installTicketScreens(page)
    await page.goto(TICKET)

    const edit = page.getByRole('button', { name: 'Modifier : Responsable' })
    for (let step = 0; step < 60; step += 1) {
      await page.keyboard.press('Tab')
      if (await edit.evaluate((element) => element === document.activeElement)) {
        break
      }
    }

    await expect(edit).toBeFocused()
    await expect(edit).toHaveCSS('opacity', '1')
    await page.keyboard.press('Enter')
    await expect(page.getByLabel('Responsable', { exact: true })).toBeVisible()
  })
})

test.describe('colonne latérale : boutons « Modifier », écran tactile', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('toujours visibles, sans survol', async ({ page }) => {
    await installTicketScreens(page)
    await page.goto(TICKET)

    await expect(page.getByRole('button', { name: 'Modifier : Responsable' })).toHaveCSS(
      'opacity',
      '1',
    )
    await expect(page.getByRole('button', { name: 'Modifier : Échéance' })).toHaveCSS(
      'opacity',
      '1',
    )
  })
})
