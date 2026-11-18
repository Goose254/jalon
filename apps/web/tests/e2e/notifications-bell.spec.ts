import { type Page } from '@playwright/test'

import {
  installNotificationsApi,
  seedNotifications,
  type NotificationsApiState,
} from '@tests/e2e/support/notificationsApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

const TICKETS = `/projets/${PROJECT_IDS.alpha}/tickets`

const open = async (
  page: Page,
  over: Partial<NotificationsApiState> = {},
): Promise<NotificationsApiState> => {
  await installTicketScreens(page)
  const state = await installNotificationsApi(page, over)
  await page.goto(TICKETS)

  return state
}

const bell = (page: Page, name: RegExp | string = /^Notifications/) =>
  page.getByRole('button', { name })

test.describe('cloche des notifications', () => {
  test("dit quelle merge request GitLab a déplacé le ticket quand personne ne l'a fait", async ({
    page,
  }) => {
    await open(page, {
      notifications: [
        {
          id: 'n0000000-0000-4000-8000-000000000009',
          kind: 'status_changed',
          issue: {
            key: 'ALP-2',
            title: 'Page de connexion',
            projectId: PROJECT_IDS.alpha,
            number: 2,
          },
          actor: null,
          source: {
            system: 'gitlab',
            toStatus: 'Terminé',
            mergeRequest: {
              iid: 12,
              title: 'ALP-2 Page de connexion',
              repository: 'equipe/portail',
            },
          },
          createdAt: new Date(Date.now() - 60_000).toISOString(),
          read: false,
        },
      ],
    })
    await bell(page).click()

    const item = page.getByRole('dialog', { name: 'Notifications' }).getByRole('listitem')
    await expect(item).toContainText(
      'Déplacé vers Terminé par la merge request !12 (equipe/portail)',
    )
    await expect(item.locator('svg')).toHaveCount(1)
    await expect(item).not.toContainText('changé automatiquement')
  })

  test('annonce le nombre de non lues en toutes lettres et en badge', async ({ page }) => {
    await open(page)

    await expect(bell(page, 'Notifications, 2 non lues')).toBeVisible()
    await expect(bell(page, 'Notifications, 2 non lues').locator('span')).toHaveText('2')
  })

  test("liste les notifications, la plus récente d'abord, avec une phrase par nature", async ({
    page,
  }) => {
    await open(page)
    await bell(page).click()

    const dialog = page.getByRole('dialog', { name: 'Notifications' })
    const items = dialog.getByRole('listitem')
    await expect(items).toHaveCount(3)
    await expect(items.nth(0)).toContainText('Sam Durand vous a assigné le ticket ALP-2')
    await expect(items.nth(0)).toContainText('Page de connexion')
    await expect(items.nth(0)).toContainText('Non lue')
    await expect(items.nth(1)).toContainText('Sam Durand a commenté ALP-4')
    await expect(items.nth(2)).toContainText('Léa Bernard vous a mentionné dans ALP-1')
    await expect(items.nth(2)).not.toContainText('Non lue')
  })

  test('un clic marque la notification lue et ouvre le ticket', async ({ page }) => {
    const state = await open(page)
    await bell(page).click()

    await page.getByRole('dialog', { name: 'Notifications' }).getByRole('link').first().click()

    await expect(page).toHaveURL(new RegExp(`${TICKETS}/2$`))
    await expect(page.getByRole('heading', { level: 1, name: 'Page de connexion' })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(bell(page, 'Notifications, 1 non lue')).toBeVisible()
    expect(state.calls[`POST /notifications/${seedNotifications()[0]!.id}/read`]).toBe(1)
  })

  test('« Tout marquer comme lu » vide le compteur', async ({ page }) => {
    const state = await open(page)
    await bell(page).click()
    await page.getByRole('button', { name: 'Tout marquer comme lu' }).click()

    await expect(bell(page, 'Notifications, aucune non lue')).toBeVisible()
    await expect(page.getByRole('dialog').getByText('Non lue')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Tout marquer comme lu' })).toBeDisabled()
    expect(state.calls['POST /notifications/read-all']).toBe(1)
  })

  test('« Charger plus » ajoute la page suivante', async ({ page }) => {
    const many = Array.from({ length: 45 }, (_, index) => ({
      ...seedNotifications()[2]!,
      id: `n9000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    }))
    await open(page, { notifications: many })
    await bell(page).click()

    const dialog = page.getByRole('dialog', { name: 'Notifications' })
    await expect(dialog.getByRole('listitem')).toHaveCount(20)
    await dialog.getByRole('button', { name: 'Charger plus' }).click()
    await expect(dialog.getByRole('listitem')).toHaveCount(40)
    await dialog.getByRole('button', { name: 'Charger plus' }).click()
    await expect(dialog.getByRole('listitem')).toHaveCount(45)
    await expect(dialog.getByRole('button', { name: 'Charger plus' })).toHaveCount(0)
  })

  test('état vide, et échec de lecture avec de quoi réessayer', async ({ page }) => {
    await open(page, { notifications: [] })
    await bell(page).click()
    await expect(page.getByText("Aucune notification pour l'instant.")).toBeVisible()
    await page.keyboard.press('Escape')

    let fail = true
    await page.route(
      (url: URL) => url.pathname === '/api/notifications',
      (route) => (fail ? route.fulfill({ status: 500, body: '{}' }) : route.fallback()),
    )
    await bell(page).click()
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
      "Les notifications n'ont pas pu être chargées.",
    )
    fail = false
    await page.getByRole('button', { name: 'Réessayer' }).click()
    await expect(page.getByText("Aucune notification pour l'instant.")).toBeVisible()
  })

  test('au clavier : Entrée ouvre, le focus entre dans le panneau, Échap ferme et rend le focus à la cloche', async ({
    page,
  }) => {
    await open(page)
    await bell(page).focus()
    await page.keyboard.press('Enter')

    const dialog = page.getByRole('dialog', { name: 'Notifications' })
    await expect(dialog).toBeVisible()
    await expect(dialog.locator(':focus')).toHaveCount(1)
    await page.keyboard.press('Escape')

    await expect(dialog).toHaveCount(0)
    await expect(bell(page)).toBeFocused()
  })

  test('une notification dont le ticket a disparu mène à la page neutre', async ({ page }) => {
    await open(page, {
      notifications: [
        {
          ...seedNotifications()[0]!,
          issue: {
            key: 'ALP-77',
            title: 'Ticket disparu',
            projectId: PROJECT_IDS.alpha,
            number: 77,
          },
        },
      ],
    })
    await bell(page).click()
    await page.getByRole('dialog').getByRole('link').click()

    await expect(page.getByRole('heading', { name: 'Ticket introuvable' })).toBeVisible()
  })

  test('relit le compteur chaque minute tant que la page est visible', async ({ page }) => {
    await page.clock.install()
    const state = await open(page)
    await expect(bell(page, 'Notifications, 2 non lues')).toBeVisible()

    state.notifications.unshift({
      ...seedNotifications()[0]!,
      id: 'n8000000-0000-4000-8000-000000000001',
    })
    await page.clock.runFor(61_000)

    await expect(bell(page, 'Notifications, 3 non lues')).toBeVisible()
  })

  test('sans réponse du serveur, la cloche reste utilisable sans badge', async ({ page }) => {
    await installTicketScreens(page)
    await page.goto(TICKETS)

    await expect(bell(page, 'Notifications')).toBeVisible()
    await expect(bell(page, 'Notifications').locator('span')).toHaveCount(0)
  })
})
