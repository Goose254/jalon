/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Page } from '@playwright/test'

import { installAdminApi } from '@tests/e2e/support/adminApi'
import { snap } from '@tests/e2e/support/evidence'
import { GUEST_IDS, installGuestMembersApi } from '@tests/e2e/support/guestMembersApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens, WORKER_PERMISSIONS } from '@tests/e2e/support/ticketsApi'
import { PEOPLE, paragraph } from '@tests/e2e/support/ticketsData'

const TICKET = `/projets/${PROJECT_IDS.alpha}/tickets/2`
const API = `/projects/${PROJECT_IDS.alpha}/issues/2`
const MANAGER: string[] = [...WORKER_PERMISSIONS, 'project.guests.manage']

const COMMENTS = {
  2: [
    {
      id: 'c-team',
      author: PEOPLE.sam,
      body: paragraph('Note interne sur le budget.'),
      createdAt: '2026-12-01T09:00:00.000Z',
      editedAt: null,
      guestVisible: false,
      byGuest: false,
    },
    {
      id: 'c-shown',
      author: PEOPLE.ada,
      body: paragraph('La maquette est prête.'),
      createdAt: '2026-12-02T09:00:00.000Z',
      editedAt: null,
      guestVisible: true,
      byGuest: false,
    },
    {
      id: 'c-guest',
      author: { id: GUEST_IDS.claire, displayName: 'Claire Externe', kind: 'guest' },
      body: paragraph('Merci, je regarde demain.'),
      createdAt: '2026-12-03T09:00:00.000Z',
      editedAt: null,
      guestVisible: false,
      byGuest: true,
    },
  ],
} as any

/** Capture une fois les animations d'entrée terminées. */
const settledSnap = async (page: Page, name: string): Promise<void> => {
  await page.evaluate((): Promise<unknown> =>
    Promise.allSettled(document.getAnimations().map((animation: Animation) => animation.finished)),
  )
  await snap(page, name)
}

test.describe('accès invité, côté membres', () => {
  test('partage un ticket, retire un partage et marque les commentaires', async ({ page }) => {
    const tickets = await installTicketScreens(page, MANAGER, { comments: COMMENTS })
    const state = await installGuestMembersApi(page)
    await page.goto(TICKET)

    await expect(page.getByText('Visible par 1 invité', { exact: true })).toBeVisible()
    const articles = page.getByRole('article')
    await expect(articles.filter({ hasText: 'Note interne' })).not.toContainText(
      'Visible par les invités',
    )
    await expect(articles.filter({ hasText: 'La maquette' })).toContainText(
      'Visible par les invités',
    )
    await expect(articles.filter({ hasText: 'Merci, je regarde' })).toContainText('Invité')

    await page.getByRole('button', { name: 'Partager avec un invité' }).click()
    const dialog = page.getByRole('dialog', { name: 'Partagé avec' })
    await expect(dialog.getByRole('cell', { name: 'Claire Externe' })).toBeVisible()
    await dialog.getByLabel('Invité', { exact: true }).selectOption({ label: 'Bruno Dehors' })
    await dialog.getByLabel('Accès').selectOption({ label: 'Lecture' })
    await dialog.getByRole('button', { name: 'Partager', exact: true }).click()
    await expect(dialog.getByRole('cell', { name: 'Bruno Dehors' })).toBeVisible()
    expect(state.sent[`POST ${API}/guest-shares`]).toEqual([
      { guestId: GUEST_IDS.bruno, level: 'read', expiresAt: null },
    ])
    await settledSnap(page, 'guest-share-dialog-light')
    await dialog.getByRole('button', { name: 'Retirer' }).first().click()
    await expect(dialog.getByRole('cell', { name: 'Claire Externe' })).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Fermer' }).click()

    const toggle = page.getByRole('switch', { name: 'Visible par les invités' })
    await expect(toggle).not.toBeChecked()
    await page.getByRole('textbox', { name: 'Ajouter un commentaire' }).click()
    await page.keyboard.type('Réponse pour le client.')
    await toggle.click({ force: true })
    await expect(toggle).toBeChecked()
    await page.getByRole('button', { name: 'Commenter' }).click()
    await expect.poll(() => tickets.sent[`POST ${API}/comments`]?.length).toBe(1)
    expect((tickets.sent[`POST ${API}/comments`]![0] as any).guestVisible).toBe(true)
    await expect(page.getByRole('switch', { name: 'Visible par les invités' })).not.toBeChecked()

    await articles
      .filter({ hasText: 'Note interne' })
      .getByRole('button', { name: 'Montrer aux invités' })
      .click()
    await expect
      .poll(() => state.sent[`PATCH ${API}/comments/c-team/guest-visibility`])
      .toEqual([{ visible: true }])
  })

  test("annonce le partage sans offrir de le gérer, ni l'interrupteur, sans le droit", async ({
    page,
  }) => {
    const tickets = await installTicketScreens(page, WORKER_PERMISSIONS, { comments: COMMENTS })
    await installGuestMembersApi(page, { canManage: false })
    await page.goto(TICKET)

    await expect(page.getByText('Visible par 1 invité', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Partager avec un invité' })).toHaveCount(0)
    await expect(page.getByRole('switch', { name: 'Visible par les invités' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Montrer aux invités' })).toHaveCount(0)
    await page.getByRole('textbox', { name: 'Ajouter un commentaire' }).click()
    await page.keyboard.type('Interne.')
    await page.getByRole('button', { name: 'Commenter' }).click()
    await expect.poll(() => tickets.sent[`POST ${API}/comments`]?.length).toBe(1)
    expect((tickets.sent[`POST ${API}/comments`]![0] as any).guestVisible).toBeUndefined()
  })

  for (const scheme of ['light', 'dark'] as const) {
    test(`section « Invités » d'un projet (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await installTicketScreens(page, MANAGER)
      const state = await installGuestMembersApi(page)
      await page.goto(`/projets/${PROJECT_IDS.alpha}/parametres/invites`)

      await expect(page.getByRole('switch', { name: 'Autoriser les invités' })).toBeChecked()
      await expect(page.getByText('claire@example.test')).toBeVisible()
      await expect(page.getByText('ALP-2 Page de connexion')).toBeVisible()
      await expect(page.getByRole('link', { name: 'Invités', exact: true })).toBeVisible()
      // Aucune invitation ni aucun rattachement depuis un projet : ce sont des gestes de l'instance.
      await expect(page.getByLabel('Adresse e-mail')).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Retirer tous ses accès' })).toHaveCount(0)
      await expect(page.getByText('Dernière connexion')).toHaveCount(0)
      expect(Object.keys(state.sent).some((key) => key.includes('invitations'))).toBe(false)
      await settledSnap(page, `guest-settings-${scheme}`)
    })

    test(`section « Invités » cachée quand l'instance n'accepte pas d'invités (${scheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await installTicketScreens(page, MANAGER)
      await installGuestMembersApi(page, { instanceEnabled: false })
      await page.goto(`/projets/${PROJECT_IDS.alpha}/parametres`)

      await expect(page.getByRole('link', { name: 'Général', exact: true })).toBeVisible()
      await expect(page.getByRole('link', { name: 'Invités', exact: true })).toHaveCount(0)
    })

    test(`administration des invités (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await installAdminApi(page)
      const state = await installGuestMembersApi(page)
      await page.goto('/administration/invites')

      await expect(page.getByRole('switch', { name: "Activer l'accès invité" })).toBeChecked()
      const table = page.getByRole('table', { name: 'Comptes invités' })
      await expect(table.getByText('Claire Externe')).toBeVisible()
      await page.getByLabel('Nom').fill('Sam')
      await page.getByLabel('Adresse e-mail').fill('sam@example.com')
      await page
        .getByLabel('Projet ou espace')
        .selectOption({ label: 'Projet : Refonte du portail' })
      await page.getByRole('button', { name: 'Inviter', exact: true }).click()
      await expect(page.getByText('Cette adresse ne peut pas être invitée.')).toBeVisible()
      expect(state.sent['POST /admin/guests']).toEqual([
        {
          displayName: 'Sam',
          email: 'sam@example.com',
          scopes: [{ kind: 'project', id: PROJECT_IDS.alpha }],
        },
      ])
      await settledSnap(page, `guest-admin-${scheme}`)
      await table.getByRole('button', { name: 'Rattachements' }).click()
      const dialog = page.getByRole('dialog')
      await dialog
        .getByLabel('Projet ou espace')
        .selectOption({ label: 'Espace : Documentation client' })
      await dialog.getByRole('button', { name: 'Rattacher' }).click()
      await expect(dialog.getByText('Espace : Documentation client')).toBeVisible()
      await settledSnap(page, `guest-admin-scopes-${scheme}`)
      await dialog.getByRole('button', { name: 'Fermer' }).click()
      await table.getByRole('button', { name: 'Désactiver' }).click()
      await page.getByRole('alertdialog').getByRole('button', { name: 'Désactiver' }).click()
      await expect(table.getByRole('button', { name: 'Réactiver' })).toBeVisible()
      expect(state.admin.guests[0]!['status']).toBe('deactivated')
    })
  }
})
