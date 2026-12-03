import { type Page } from '@playwright/test'

import { installAdminApi } from '@tests/e2e/support/adminApi'
import { installNotificationsApi } from '@tests/e2e/support/notificationsApi'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { member, ROLES } from '@tests/e2e/support/projectsData'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { ADA, PAGE_IDS, SAM, SPACE_IDS, doc } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'
import { paragraph } from '@tests/e2e/support/ticketsData'

const BOT = {
  id: '50000000-0000-4000-8000-000000000001',
  displayName: 'Robot de livraison',
  kind: 'service_account',
}

const botMember = (id: string) =>
  member(id, BOT.displayName, ROLES[1]!, {
    principalType: 'service_account',
    principalId: BOT.id,
    email: null,
  })

const json = (body: unknown) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify(body),
})

test.describe('un compte de service dans les listes de membres', () => {
  test("le membre d'un projet porte la mention « Application », une icône et aucune adresse", async ({
    page,
  }) => {
    await installProjectsApi(page, {
      members: {
        [PROJECT_IDS.alpha]: [member('1', 'Ada Admin', ROLES[3]!), botMember('2')],
      },
    })
    await page.goto(`/projets/${PROJECT_IDS.alpha}/parametres/membres`)

    const row = page.getByRole('row', { name: /Robot de livraison/ })
    await expect(row.getByText('Application', { exact: true })).toBeVisible()
    await expect(row).not.toContainText('@')
    await expect(row.locator('[data-application]')).toHaveCount(1)
    await expect(row.locator('[data-application]')).not.toContainText('RD')
    await expect(
      page.getByRole('row', { name: /Ada Admin/ }).locator('[data-application]'),
    ).toHaveCount(0)
    await expect(page.getByRole('link', { name: /Robot de livraison/ })).toHaveCount(0)
  })

  test("la boîte d'ajout n'offre pas les comptes de service et renvoie à l'administration pour qui les gère", async ({
    page,
  }) => {
    await installProjectsApi(page, { instancePermissions: ['instance.service_accounts.manage'] })
    await page.goto(`/projets/${PROJECT_IDS.alpha}/parametres/membres`)
    await page.getByRole('button', { name: 'Ajouter un membre' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter un membre' })

    await expect(dialog.getByText(/Les comptes de service ne s'ajoutent pas ici/)).toBeVisible()
    await expect(
      dialog.getByRole('link', { name: 'Gérer les comptes de service' }),
    ).toHaveAttribute('href', '/administration/comptes-de-service')
    await expect(dialog.getByRole('radio')).toHaveCount(2)
  })

  test("sans la permission, la boîte d'ajout du projet n'en dit rien", async ({ page }) => {
    await installProjectsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/parametres/membres`)
    await page.getByRole('button', { name: 'Ajouter un membre' }).click()

    await expect(page.getByText(/Les comptes de service ne s'ajoutent pas ici/)).toHaveCount(0)
  })

  test("le membre d'un espace porte la mention, et la boîte d'ajout renvoie à l'administration", async ({
    page,
  }) => {
    await installSpacesApi(page, {
      instancePermissions: ['instance.spaces.create', 'instance.service_accounts.manage'],
      members: {
        [SPACE_IDS.wiki]: [member('1', 'Ada Admin', ROLES[3]!), botMember('2')],
      },
    })
    await page.goto('/espaces/WIKI/parametres/membres')

    const row = page.getByRole('row', { name: /Robot de livraison/ })
    await expect(row.getByText('Application', { exact: true })).toBeVisible()
    await expect(row).not.toContainText('@')
    await expect(row.locator('[data-application]')).toHaveCount(1)

    await page.getByRole('button', { name: 'Ajouter un membre' }).click()
    await expect(
      page.getByRole('dialog').getByRole('link', { name: 'Gérer les comptes de service' }),
    ).toBeVisible()
  })
})

test.describe('un compte de service comme auteur', () => {
  const openAudit = async (page: Page) => {
    await installAdminApi(page)
    await page.route('**/api/admin/audit-events**', (route) =>
      route.fulfill(
        json({
          events: [
            {
              id: '00000000-0000-4000-8000-000000000001',
              createdAt: new Date().toISOString(),
              action: 'api_token.create',
              targetType: 'service_account',
              targetId: BOT.id,
              data: null,
              ip: '203.0.113.24',
              actor: {
                id: BOT.id,
                displayName: BOT.displayName,
                email: 'sa@example.com',
                kind: 'service_account',
              },
            },
            {
              id: '00000000-0000-4000-8000-000000000002',
              createdAt: new Date().toISOString(),
              action: 'user.deactivate',
              targetType: 'user',
              targetId: BOT.id,
              data: null,
              ip: null,
              actor: { id: ADA.id, displayName: 'Ada Admin', email: 'ada.admin@example.com' },
            },
          ],
          nextCursor: null,
        }),
      ),
    )
    await page.goto('/administration/journal')
  }

  test("le journal d'audit montre l'acteur avec la mention « Application »", async ({ page }) => {
    await openAudit(page)

    const bot = page.getByRole('row', { name: /Jeton d'API créé/ })
    await expect(bot.getByText('Robot de livraison')).toBeVisible()
    await expect(bot.getByText('Application', { exact: true })).toBeVisible()
    await expect(bot).toContainText('Compte de service')
    const person = page.getByRole('row', { name: /Compte désactivé/ })
    await expect(person.getByText('Application', { exact: true })).toHaveCount(0)
  })

  test("la fiche d'un ticket montre le rapporteur, l'historique et les commentaires sans lien de profil", async ({
    page,
  }) => {
    const state = await installTicketScreens(page)
    const target = state.issues.find((issue) => issue.number === 3)!
    target.reporter = BOT as never
    state.history[3] = [
      {
        id: '90000000-0000-4000-8000-000000000001',
        field: 'title',
        before: 'Ancien',
        after: target.title,
        actor: BOT as never,
        createdAt: '2026-11-17T09:00:00.000Z',
      },
    ]
    state.comments[3] = [
      {
        id: 'a0000000-0000-4000-8000-000000000001',
        author: BOT as never,
        body: paragraph('Livré par la CI.'),
        createdAt: '2026-11-17T09:00:00.000Z',
        editedAt: null,
      },
    ]
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets/3`)

    const reporter = page.locator('dd').filter({ hasText: 'Robot de livraison' })
    await expect(reporter.getByText('Application', { exact: true })).toBeVisible()
    await expect(reporter.locator('[data-application]')).toHaveCount(1)
    const comment = page.getByRole('article').filter({ hasText: 'Livré par la CI.' })
    await expect(comment.getByText('Application', { exact: true })).toBeVisible()

    await page.getByRole('tab', { name: 'Historique' }).click()
    const history = page.getByRole('listitem').filter({ hasText: 'Robot de livraison' })
    await expect(history.getByText('Application', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: /Robot de livraison/ })).toHaveCount(0)
  })

  test('la page montre son dernier éditeur et les contributeurs de ses versions avec la mention', async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    const home = state.pages.find((entry) => entry.id === PAGE_IDS.home)!
    home.lastEditor = BOT as never
    state.versions[PAGE_IDS.home] = [
      {
        id: '80000000-0000-4000-8000-000000000009',
        sequence: 3,
        label: null,
        origin: 'manual',
        author: BOT as never,
        contributors: [BOT as never, SAM],
        createdAt: new Date(Date.now() - 3_600_000).toISOString(),
        content: doc('Version du robot'),
      },
    ] as never
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.home}`)

    const meta = page.getByText(/Dernière modification par/)
    await expect(meta).toContainText('Robot de livraison')
    await expect(meta.getByText('Application', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: /Robot de livraison/ })).toHaveCount(0)

    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.home}?tab=history`)
    const version = page.getByRole('article').filter({ hasText: 'Version 3' })
    await expect(version).toContainText('Par Robot de livraison')
    await expect(version).toContainText(/avec\s*(SD)?\s*Sam Durand/)
    await expect(version.getByText('Application', { exact: true })).toBeVisible()
  })

  test('une pièce jointe déposée par le compte de service porte la mention, sans lien de profil', async ({
    page,
  }) => {
    const state = await installTicketScreens(page)
    state.attachments[3] = [
      {
        id: 'b0000000-0000-4000-8000-000000000001',
        fileName: 'rapport.pdf',
        contentType: 'application/pdf',
        size: 2048,
        sha256: 'a'.repeat(64),
        uploader: BOT as never,
        createdAt: '2026-11-17T09:00:00.000Z',
      },
    ]
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets/3?tab=attachments`)

    const item = page.getByRole('listitem').filter({ hasText: 'rapport.pdf' })
    await expect(item).toContainText('Robot de livraison')
    await expect(item.getByText('Application', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: /Robot de livraison/ })).toHaveCount(0)
  })

  test("la cloche marque d'une mention l'auteur d'une notification qui est un compte de service", async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installNotificationsApi(page, {
      notifications: [
        {
          id: 'n0000000-0000-4000-8000-000000000011',
          kind: 'comment',
          issue: {
            key: 'ALP-2',
            title: 'Page de connexion',
            projectId: PROJECT_IDS.alpha,
            number: 2,
          },
          actor: BOT as never,
          createdAt: new Date(Date.now() - 60_000).toISOString(),
          read: false,
        },
      ],
    })
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)
    await page.getByRole('button', { name: /^Notifications/ }).click()

    const item = page.getByRole('dialog', { name: 'Notifications' }).getByRole('listitem')
    await expect(item).toContainText('Robot de livraison a commenté ALP-2')
    await expect(item.getByText('Application', { exact: true })).toBeVisible()
  })
})
