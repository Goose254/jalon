/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Page, Route } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installInboundMailApi } from '@tests/e2e/support/inboundMailApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens, WORKER_PERMISSIONS } from '@tests/e2e/support/ticketsApi'

const ADMIN = '/administration/parametres'
const PROJECT_MAIL = `/projets/${PROJECT_IDS.alpha}/parametres/courriel`
const ADDRESS = 'jalon+k7m2q9x4w3r8t6y5p2n4b7v3c9@example.com'

/** Capture une fois les animations d'entrée terminées. */
const settledSnap = async (page: Page, name: string): Promise<void> => {
  await page.evaluate((): Promise<unknown> =>
    Promise.all(
      document
        .getAnimations()
        .map((animation: Animation) => animation.finished.catch((): undefined => undefined)),
    ),
  )
  await snap(page, name)
}

const fitsWidth = (page: Page): Promise<boolean> =>
  page.evaluate((): boolean => document.documentElement.scrollWidth <= window.innerWidth)

/** L'écran du projet, avec la section du courriel servie par un faux serveur qui garde l'adresse courante. */
const withProjectMail = async (page: Page, instanceEnabled: boolean = true): Promise<string[]> => {
  await installTicketScreens(page, [...WORKER_PERMISSIONS, 'project.mail.manage'])
  const addresses: string[] = [ADDRESS]
  const view = (): Record<string, unknown> => ({
    enabled: true,
    address: instanceEnabled ? addresses.at(-1) : null,
    typeId: null,
    applyTemplate: true,
    instanceEnabled,
  })
  await page.route(`**/api/projects/${PROJECT_IDS.alpha}/mail**`, async (route: Route) => {
    const request = route.request()
    if (request.method() === 'POST') {
      addresses.push('jalon+a2b3c4d5e6f7g2h3j4k5m6n7p2@example.com')
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(view()),
    })
  })

  return addresses
}

test.describe('courriel entrant : administration', () => {
  test('montre la section, essaie la connexion et liste les courriels reçus', async ({ page }) => {
    const state = await installInboundMailApi(page, { testResult: 'auth_failed' })
    await page.goto(ADMIN)

    const card = page.locator('section').filter({
      has: page.getByRole('heading', { name: 'Courriel entrant' }),
    })
    await expect(card.getByLabel('Serveur IMAP')).toHaveValue('imap.example.com')
    await expect(card.getByLabel('Mot de passe', { exact: true })).toHaveValue('')
    await expect(card).toContainText('2 messages traités')
    await card.getByRole('button', { name: 'Tester la connexion' }).click()
    await expect(
      card.getByText("Le serveur a refusé l'identifiant ou le mot de passe."),
    ).toBeVisible()

    const log = page.getByRole('table', { name: 'Courriels reçus' })
    await expect(log.getByRole('row', { name: /stranger\.example\.org/ })).toContainText(
      'Aucun compte à cette adresse',
    )
    await log.scrollIntoViewIfNeeded()
    await settledSnap(page, 'mailin-admin-log')

    await card.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(card.getByText('Enregistré.')).toBeVisible()
    expect(state.sent['PUT /admin/inbound-mail']?.[0]).not.toHaveProperty('password')
  })

  test('en anglais', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('jalon-language', 'en'))
    await installInboundMailApi(page)
    await page.goto(ADMIN)

    await expect(page.getByRole('heading', { name: 'Incoming email' })).toBeVisible()
    await page.getByRole('button', { name: 'Test the connection' }).click()
    await expect(page.getByText('Connection succeeded: the folder can be read.')).toBeVisible()
    await page.getByRole('heading', { name: 'Incoming email' }).scrollIntoViewIfNeeded()
    await settledSnap(page, 'mailin-admin-en')
  })
})

test.describe('courriel entrant : projet', () => {
  test('montre l’adresse et la régénère après confirmation', async ({ page }) => {
    await withProjectMail(page)
    await page.goto(PROJECT_MAIL)

    await expect(page.getByLabel('Adresse du projet')).toHaveValue(ADDRESS)
    await settledSnap(page, 'mailin-project')
    await page.getByRole('button', { name: "Régénérer l'adresse" }).click()
    const dialog = page.getByRole('alertdialog', { name: "Régénérer l'adresse du projet ?" })
    await expect(dialog.getByRole('button', { name: 'Annuler' })).toBeFocused()
    await settledSnap(page, 'mailin-project-regenerate')
    await dialog.getByRole('button', { name: "Régénérer l'adresse" }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByLabel('Adresse du projet')).toHaveValue(
      'jalon+a2b3c4d5e6f7g2h3j4k5m6n7p2@example.com',
    )
  })

  test('prévient quand l’instance ne relève pas de boîte', async ({ page }) => {
    await withProjectMail(page, false)
    await page.goto(PROJECT_MAIL)

    await expect(page.getByText(/n'est pas activé pour cette instance/)).toBeVisible()
    await expect(page.getByLabel('Adresse du projet')).toHaveCount(0)
  })

  test('la fiche d’un ticket montre ce qui vient d’un courriel', async ({ page }) => {
    const tickets = await installTicketScreens(page)
    const author = { id: '00000000-0000-7000-8000-000000000002', displayName: 'Sam Durand' }
    tickets.history[3] = [
      {
        id: '90000000-0000-4000-8000-000000000021',
        field: 'created',
        before: null,
        after: { title: 'Imprimante en panne' },
        actor: author,
        origin: { kind: 'mail' },
        createdAt: '2026-12-15T09:00:00.000Z',
      } as any,
    ]
    tickets.comments[3] = [
      {
        id: 'a0000000-0000-4000-8000-000000000021',
        author,
        origin: { kind: 'mail' },
        body: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Je m’en occupe.' }] }],
        } as any,
        createdAt: '2026-12-15T09:05:00.000Z',
        editedAt: null,
      } as any,
    ]
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets/3`)

    const comment = page.getByRole('article').filter({ hasText: 'Je m’en occupe.' })
    await expect(comment).toContainText('Reçu par courriel')
    await comment.scrollIntoViewIfNeeded()
    await settledSnap(page, 'mailin-ticket-comment')
    await page.getByRole('tab', { name: 'Historique' }).click()
    await expect(page.getByRole('listitem').filter({ hasText: 'Créé par courriel' })).toBeVisible()
    await settledSnap(page, 'mailin-ticket-history')
  })
})

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`courriel entrant à 360 px, thème ${colorScheme}`, () => {
    test.use({ viewport: { width: 360, height: 800 }, colorScheme })

    test('la section, le journal et les réglages du projet tiennent dans la largeur', async ({
      page,
    }) => {
      await installInboundMailApi(page)
      await page.goto(ADMIN)
      await expect(page.getByRole('heading', { name: 'Courriel entrant' })).toBeVisible()
      await page.getByRole('heading', { name: 'Courriel entrant' }).scrollIntoViewIfNeeded()
      expect(await fitsWidth(page)).toBe(true)
      await settledSnap(page, `mailin-admin-360-${colorScheme}`)
      await page.getByRole('table', { name: 'Courriels reçus' }).scrollIntoViewIfNeeded()
      await settledSnap(page, `mailin-log-360-${colorScheme}`)

      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await withProjectMail(page)
      await page.goto(PROJECT_MAIL)
      await expect(page.getByLabel('Adresse du projet')).toHaveValue(ADDRESS)
      expect(await fitsWidth(page)).toBe(true)
      await settledSnap(page, `mailin-project-360-${colorScheme}`)
    })
  })
}
