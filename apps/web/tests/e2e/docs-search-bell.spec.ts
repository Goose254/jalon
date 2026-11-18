import { installNotificationsApi } from '@tests/e2e/support/notificationsApi'
import { installProjectsApi } from '@tests/e2e/support/projectsApi'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS, SPACE_IDS } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

test.describe('recherche des tickets et des pages', () => {
  test("un résultat de page porte l'espace et la mention « Page », et ouvre la page", async ({
    page,
  }) => {
    await installSpacesApi(page, {
      searchHits: [
        {
          kind: 'page',
          id: PAGE_IDS.start,
          title: 'Démarrage',
          titleMatches: [{ start: 0, end: 3 }],
          spaceId: SPACE_IDS.wiki,
          spaceKey: 'WIKI',
          excerpt: { text: 'Comment démarrer', matches: [{ start: 8, end: 12 }] },
        },
        {
          kind: 'issue',
          key: 'ALP-1',
          number: 1,
          projectId: '10000000-0000-4000-8000-000000000001',
          title: 'Démarrage du portail',
          titleMatches: [],
          status: { name: 'À faire', category: 'todo' },
          excerpt: null,
        },
      ],
    })
    await page.goto('/espaces')

    await page
      .getByRole('combobox', { name: 'Rechercher dans les tickets et les pages' })
      .fill('dém')
    const options = page.getByRole('option')
    await expect(options).toHaveCount(2)
    await expect(options.first()).toContainText('WIKI')
    await expect(options.first()).toContainText('Page')
    await expect(options.nth(1)).toContainText('ALP-1')

    await options.first().click()
    await expect(page).toHaveURL(new RegExp(`/espaces/WIKI/pages/${PAGE_IDS.start}$`))
  })

  test('la recherche demande les deux natures de résultats', async ({ page }) => {
    await installSpacesApi(page)
    const request = page.waitForRequest((r) => r.url().includes('/api/search'))
    await page.goto('/espaces')
    await page
      .getByRole('combobox', { name: 'Rechercher dans les tickets et les pages' })
      .fill('guide')

    expect(new URL((await request).url()).searchParams.get('kind')).toBe('all')
  })
})

test.describe('cloche : deux sources, une liste', () => {
  test('fusionne les mentions de page et les notifications de ticket, par date, avec un seul compteur', async ({
    page,
  }) => {
    await installProjectsApi(page)
    const state = await installNotificationsApi(page, {
      pageNotifications: [
        {
          id: 'pn000000-0000-4000-8000-000000000001',
          kind: 'mentioned',
          page: {
            id: PAGE_IDS.start,
            title: 'Démarrage',
            spaceId: SPACE_IDS.wiki,
            spaceKey: 'WIKI',
          },
          actor: { id: 'u1', displayName: 'Léa Bernard' },
          createdAt: new Date(Date.now() - 60_000).toISOString(),
          read: false,
        },
      ],
    })
    await page.goto('/projets')

    // Deux tickets non lus et une mention de page non lue : trois.
    await expect(page.getByRole('button', { name: 'Notifications, 3 non lues' })).toBeVisible()
    await page.getByRole('button', { name: /^Notifications/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Notifications' })
    const items = dialog.getByRole('listitem')
    await expect(items).toHaveCount(4)
    // La mention, la plus récente, passe devant les tickets.
    await expect(items.first()).toContainText('Léa Bernard vous a mentionné dans une page')
    await expect(items.first()).toContainText('Démarrage')

    await items.first().click()
    await expect(page).toHaveURL(new RegExp(`/espaces/WIKI/pages/${PAGE_IDS.start}$`))
    expect(state.pageNotifications[0]!.read).toBe(true)
    expect(state.notifications.filter((n) => !n.read)).toHaveLength(2)
  })

  test('« Tout marquer comme lu » agit sur les deux sources', async ({ page }) => {
    await installProjectsApi(page)
    const state = await installNotificationsApi(page, {
      pageNotifications: [
        {
          id: 'pn000000-0000-4000-8000-000000000001',
          kind: 'mentioned',
          page: {
            id: PAGE_IDS.start,
            title: 'Démarrage',
            spaceId: SPACE_IDS.wiki,
            spaceKey: 'WIKI',
          },
          actor: null,
          createdAt: new Date(Date.now() - 60_000).toISOString(),
          read: false,
        },
      ],
    })
    await page.goto('/projets')

    await page.getByRole('button', { name: /^Notifications/ }).click()
    await page.getByRole('button', { name: 'Tout marquer comme lu' }).click()
    await expect(page.getByRole('button', { name: 'Notifications, aucune non lue' })).toBeVisible()
    expect(state.pageNotifications.every((n) => n.read)).toBe(true)
    expect(state.notifications.every((n) => n.read)).toBe(true)
  })
})
