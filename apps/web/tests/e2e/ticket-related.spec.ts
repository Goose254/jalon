/* eslint-disable @typescript-eslint/no-explicit-any */
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'
import { PEOPLE, paragraph } from '@tests/e2e/support/ticketsData'

const BASE = `/projets/${PROJECT_IDS.alpha}/tickets`
const API = `/projects/${PROJECT_IDS.alpha}/issues`

test.describe('commentaires', () => {
  test('ajoute un commentaire avec une mention, puis le modifie et le supprime', async ({
    page,
  }) => {
    const state = await installTicketScreens(page)
    await page.goto(`${BASE}/2`)

    const editor = page.getByRole('textbox', { name: 'Ajouter un commentaire' })
    await editor.click()
    await page.keyboard.type('Bonjour @Sam')
    const list = page.getByRole('listbox', { name: 'Personnes à mentionner' })
    await expect(list.getByRole('option', { name: 'Sam Durand' })).toBeVisible()
    await page.keyboard.press('Enter')
    await page.keyboard.type('merci de relire.')
    await page.getByRole('button', { name: 'Commenter' }).click()

    const comment = page.getByRole('article')
    await expect(comment).toContainText('@Sam Durand')
    await expect(comment).toContainText('merci de relire.')
    const body = (state.sent[`POST ${API}/2/comments`]!.at(-1) as any).body
    expect(body.content[0].content).toEqual([
      { type: 'text', text: 'Bonjour ' },
      { type: 'mention', attrs: { userId: PEOPLE.sam.id, label: 'Sam Durand' } },
      { type: 'text', text: ' merci de relire.' },
    ])
    await expect(page.getByRole('tab', { name: 'Commentaires (1)' })).toBeVisible()

    await comment.getByRole('button', { name: 'Modifier' }).click()
    const edit = page.getByRole('textbox', { name: 'Modifier', exact: true })
    await edit.click()
    await page.keyboard.press('Control+End')
    await page.keyboard.type(' Et merci.')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(comment).toContainText('Et merci.')
    await expect(comment).toContainText('(modifié)')

    await comment.getByRole('button', { name: 'Supprimer' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await expect(page.getByText("Aucun commentaire pour l'instant.")).toBeVisible()
  })

  test('référence un ticket avec # et le rend en lien court', async ({ page }) => {
    const state = await installTicketScreens(page)
    await page.goto(`${BASE}/2`)

    await page.getByRole('textbox', { name: 'Ajouter un commentaire' }).click()
    await page.keyboard.type('Voir #ALP-3')
    await expect(page.getByRole('option', { name: /ALP-3/ })).toBeVisible()
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Commenter' }).click()

    const link = page.getByRole('article').getByRole('link', { name: 'ALP-3' })
    await expect(link).toHaveAttribute('href', '/t/ALP-3')
    const body = (state.sent[`POST ${API}/2/comments`]!.at(-1) as any).body
    expect(body.content[0].content[1]).toEqual({ type: 'issueRef', attrs: { key: 'ALP-3' } })
  })

  test('cite une page avec [[ et la rend en pastille résolue', async ({ page }) => {
    const state = await installTicketScreens(page)
    const PAGE_ID = '30000000-0000-4000-8000-000000000003'
    const item = {
      kind: 'page',
      id: PAGE_ID,
      title: "Guide d'accueil",
      pageKind: 'page',
      icon: null,
      iconColor: null,
      spaceId: '40000000-0000-4000-8000-000000000004',
      spaceKey: 'DOC',
    }
    await page.route(
      (url: URL) => url.pathname === '/api/search',
      (route) =>
        route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({ results: [{ ...item, titleMatches: [], excerpt: null }] }),
        }),
    )
    await page.route(
      (url: URL) => url.pathname === '/api/references/resolve',
      (route) =>
        route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({ resolved: [item] }),
        }),
    )
    await page.goto(`${BASE}/2`)

    await page.getByRole('textbox', { name: 'Ajouter un commentaire' }).click()
    await page.keyboard.type('Lire [[Guide')
    await expect(page.getByRole('option', { name: "Guide d'accueil" })).toBeVisible()
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Commenter' }).click()

    const link = page.getByRole('article').getByRole('link', { name: "Guide d'accueil" })
    await expect(link).toHaveAttribute('href', `/espaces/DOC/pages/${PAGE_ID}`)
    const body = (state.sent[`POST ${API}/2/comments`]!.at(-1) as any).body
    expect(body.content[0].content[1]).toEqual({ type: 'pageRef', attrs: { pageId: PAGE_ID } })
  })

  test("montre la pastille neutre d'une page que la personne ne lit pas", async ({ page }) => {
    const PAGE_ID = '30000000-0000-4000-8000-000000000009'
    await installTicketScreens(page, undefined, {
      comments: {
        2: [
          {
            id: '50000000-0000-4000-8000-000000000001',
            author: PEOPLE.sam,
            body: {
              type: 'doc',
              content: [
                { type: 'paragraph', content: [{ type: 'pageRef', attrs: { pageId: PAGE_ID } }] },
              ],
            },
            createdAt: '2026-01-01T10:00:00.000Z',
            editedAt: null,
          },
        ],
      },
    })
    await page.route(
      (url: URL) => url.pathname === '/api/references/resolve',
      (route) =>
        route.fulfill({ contentType: 'application/json', body: JSON.stringify({ resolved: [] }) }),
    )
    await page.goto(`${BASE}/2`)

    const chip = page.getByRole('article').getByText('Page inaccessible')
    await expect(chip).toBeVisible()
    await expect(chip).not.toHaveAttribute('href')
  })

  test('met en forme et ne produit que des nœuds que le serveur accepte', async ({ page }) => {
    const state = await installTicketScreens(page)
    await page.goto(`${BASE}/2`)

    await page.getByRole('textbox', { name: 'Ajouter un commentaire' }).click()
    await page.getByRole('button', { name: 'Gras' }).click()
    await expect(page.getByRole('button', { name: 'Gras' })).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.type('important')
    await page.getByRole('button', { name: 'Gras' }).click()
    await page.keyboard.type(' ')
    await page.getByRole('button', { name: 'Lien' }).click()
    await page.getByLabel('Adresse du lien').fill('javascript:alert(1)')
    await page.getByRole('button', { name: 'Appliquer' }).click()
    await expect(page.getByText('seuls http, https et mailto sont acceptés')).toBeVisible()
    await page.getByLabel('Adresse du lien').fill('example.com/aide')
    await page.getByRole('button', { name: 'Appliquer' }).click()
    await page.getByRole('button', { name: 'Liste à puces' }).click()
    await page.keyboard.type('un point')
    await page.getByRole('button', { name: 'Commenter' }).click()

    const comment = page.getByRole('article')
    await expect(comment.locator('strong')).toHaveText('important')
    await expect(comment.getByRole('link', { name: 'https://example.com/aide' })).toHaveAttribute(
      'rel',
      'noopener noreferrer nofollow',
    )
    expect(state.sent[`POST ${API}/2/comments`]).toHaveLength(1)
  })
})

test.describe('pièces jointes', () => {
  test('dépose un fichier par le bouton, voit sa vignette, le supprime', async ({ page }) => {
    const state = await installTicketScreens(page)
    await page.goto(`${BASE}/2?tab=attachments`)

    await expect(page.getByText('Aucune pièce jointe.')).toBeVisible()
    await page.locator('input[type=file]').setInputFiles({
      name: 'maquette.png',
      mimeType: 'image/png',
      buffer: Buffer.from('png'),
    })

    const item = page.getByRole('listitem').filter({ hasText: 'maquette.png' })
    await expect(item).toBeVisible()
    await expect(item.locator('img')).toHaveAttribute(
      'src',
      new RegExp(`/api${API}/2/attachments/.+/content$`),
    )
    await expect(item).toContainText('2 Ko')
    await expect(item).toContainText('image/png')
    await expect(page.getByRole('tab', { name: 'Pièces jointes (1)' })).toBeVisible()

    await item.getByRole('button', { name: 'Supprimer' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
    await expect(page.getByText('Aucune pièce jointe.')).toBeVisible()
    expect(state.attachments[2]).toHaveLength(0)
  })

  test('accepte un dépôt sur la section ; un fichier non image se télécharge', async ({ page }) => {
    await installTicketScreens(page)
    await page.goto(`${BASE}/2?tab=attachments`)
    await expect(page.getByRole('button', { name: 'Ajouter un fichier' })).toBeVisible()
    await expect(page.getByText('Aucune pièce jointe.')).toBeVisible()

    const dataTransfer = await page.evaluateHandle(() => {
      const transfer = new DataTransfer()
      transfer.items.add(new File(['pdf'], 'cahier.pdf', { type: 'application/pdf' }))

      return transfer
    })
    await page.getByRole('tabpanel').locator('div').first().dispatchEvent('drop', { dataTransfer })

    const item = page.getByRole('listitem').filter({ hasText: 'cahier.pdf' })
    await expect(item).toBeVisible()
    await expect(item.locator('img')).toHaveCount(0)
    await expect(item.getByRole('link', { name: 'cahier.pdf', exact: true })).toHaveAttribute(
      'download',
      'cahier.pdf',
    )
  })

  test("montre le refus de la limite de pièces jointes et celui d'un fichier trop gros", async ({
    page,
  }) => {
    await installTicketScreens(page, undefined, { attachmentLimit: 0 })
    await page.goto(`${BASE}/2?tab=attachments`)

    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('a') })
    await expect(page.getByRole('alert')).toContainText('nombre maximal de pièces jointes')
    await page.getByRole('button', { name: 'Fermer' }).click()

    await page.route(`**/api${API}/2/attachments`, (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({
            status: 413,
            contentType: 'application/json',
            body: '{"statusCode":413}',
          })
        : route.fallback(),
    )
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: Buffer.from('b') })
    await expect(page.getByRole('alert')).toContainText('trop volumineux')
  })
})

test.describe('liens', () => {
  test('ajoute un lien, le dit dans le bon sens, refuse un doublon, le retire', async ({
    page,
  }) => {
    const state = await installTicketScreens(page)
    await page.goto(`${BASE}/2?tab=links`)

    await expect(page.getByText('Aucun lien.')).toBeVisible()
    await page.getByLabel('Relation').selectOption({ label: 'Bloque' })
    await page.getByLabel('Clé du ticket').fill('alp-3')
    await page.getByRole('button', { name: 'Lier', exact: true }).click()

    const row = page.getByRole('listitem').filter({ hasText: 'Mettre à jour la documentation' })
    await expect(row).toContainText('Bloque')
    await expect(row.getByRole('link', { name: 'ALP-3' })).toHaveAttribute('href', `${BASE}/3`)
    expect(state.sent[`POST ${API}/2/links`]?.at(-1)).toEqual({
      type: 'blocks',
      targetKey: 'ALP-3',
    })

    await page.getByLabel('Clé du ticket').fill('ALP-3')
    await page.getByRole('button', { name: 'Lier', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('déjà liés')

    await page.getByLabel('Clé du ticket').fill('pas une clé')
    await page.getByRole('button', { name: 'Lier', exact: true }).click()
    await expect(page.getByText("La clé d'un ticket ressemble à ABC-12.")).toBeVisible()

    await row.getByRole('button', { name: 'Retirer' }).click()
    await expect(page.getByText('Aucun lien.')).toBeVisible()
  })

  test('un ticket lié que la personne ne peut pas lire reste « non visible »', async ({ page }) => {
    await installTicketScreens(page, undefined, {
      hiddenKeys: ['ALP-4'],
      links: {
        2: [
          {
            id: 'l1',
            type: 'blocks',
            relation: 'blocked_by',
            targetNumber: 4,
            createdAt: '2026-11-16T10:00:00.000Z',
          },
        ],
      },
    })
    await page.goto(`${BASE}/2?tab=links`)

    const row = page.getByRole('listitem').filter({ hasText: 'Est bloqué par' })
    await expect(row).toContainText('Ticket non visible')
    await expect(row).not.toContainText('ALP-4')
    await expect(row).not.toContainText('Erreur 500')
    await expect(row.getByRole('link')).toHaveCount(0)
  })

  test('un lien vers un ticket inconnu est refusé sans rien révéler', async ({ page }) => {
    await installTicketScreens(page, undefined, { hiddenKeys: ['ALP-4'] })
    await page.goto(`${BASE}/2?tab=links`)

    await page.getByLabel('Clé du ticket').fill('ALP-4')
    await page.getByRole('button', { name: 'Lier', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText("n'existe plus ou n'est plus accessible")
  })
})

test.describe('historique', () => {
  test("dit qui a changé quoi, avec l'avant et l'après", async ({ page }) => {
    await installTicketScreens(page, undefined, {
      history: {
        2: [
          {
            id: 'h1',
            field: 'title',
            before: 'Connexion',
            after: 'Page de connexion',
            actor: PEOPLE.ada,
            createdAt: '2026-11-16T10:00:00.000Z',
          },
          {
            id: 'h2',
            field: 'description',
            before: paragraph('a'),
            after: paragraph('b'),
            actor: PEOPLE.sam,
            createdAt: '2026-11-16T11:00:00.000Z',
          },
          {
            id: 'h3',
            field: 'priority',
            before: 'low',
            after: 'high',
            actor: PEOPLE.sam,
            createdAt: '2026-11-16T12:00:00.000Z',
          },
          {
            id: 'h4',
            field: 'status',
            before: { id: 'x', name: 'À faire' },
            after: { id: 'y', name: 'En cours' },
            actor: PEOPLE.ada,
            createdAt: '2026-11-16T13:00:00.000Z',
          },
          {
            id: 'h5',
            field: 'custom:estimation',
            before: null,
            after: 5,
            actor: PEOPLE.ada,
            createdAt: '2026-11-16T14:00:00.000Z',
          },
          {
            id: 'h6',
            field: 'link',
            before: null,
            after: { id: 'z', name: 'ALP-3', relation: 'blocks' },
            actor: PEOPLE.ada,
            createdAt: '2026-11-16T15:00:00.000Z',
          },
          {
            id: 'h7',
            field: 'attachment',
            before: null,
            after: { id: 'q', name: 'maquette.png', size: 12 },
            actor: PEOPLE.ada,
            createdAt: '2026-11-16T16:00:00.000Z',
          },
        ],
      },
    })
    await page.goto(`${BASE}/2?tab=history`)

    const history = page.getByRole('tabpanel')
    await expect(history).toContainText('Ada Admin a créé le ticket')
    await expect(history).toContainText('a modifié le titre')
    await expect(history).toContainText('De « Connexion » à « Page de connexion »')
    await expect(history).toContainText('Sam Durand a modifié la description')
    await expect(history).toContainText('De « Basse » à « Haute »')
    await expect(history).toContainText('De « À faire » à « En cours »')
    await expect(history).toContainText('a modifié le champ « Estimation »')
    await expect(history).toContainText('Défini sur « 5 »')
    await expect(history).toContainText('a ajouté un lien : Bloque ALP-3')
    await expect(history).toContainText('a joint le fichier maquette.png')
  })
})
