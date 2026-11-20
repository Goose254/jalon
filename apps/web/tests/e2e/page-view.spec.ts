import { type Locator, type Page } from '@playwright/test'

import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS, READER } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const OPEN = `/espaces/WIKI/pages/${PAGE_IDS.home}`

type Controls = {
  close: (code: number) => void
  link: (open: boolean) => void
  authenticate: (readOnly: boolean) => void
  giveUp: () => void
  users: (users: { userId: string; name: string; color: string }[]) => void
  restored: () => void
  connections: number
}

const controls = <T>(page: Page, run: (api: Controls) => T): Promise<T> =>
  page.evaluate(`(${run.toString()})(window.__jalonCollab)`) as Promise<T>
const editor = (page: Page): Locator => page.getByRole('textbox', { name: 'Contenu de la page' })
const badge = (page: Page): Locator => page.locator('[data-collab-status]')
// La barre d'outils de la page ; le champ de commentaire a la sienne, plus bas.
const toolbar = (page: Page): Locator => page.locator('[class*="editorFrame"]').getByRole('toolbar')

test.describe('la page ouverte', () => {
  test('montre la connexion, la présence des autres avec leur nom, et un éditeur modifiable', async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)

    await expect(badge(page)).toHaveAttribute('data-collab-status', 'connected')
    await expect(editor(page)).toHaveAttribute('contenteditable', 'true')
    await expect(toolbar(page)).toBeVisible()

    await controls(page, (api) =>
      api.users([
        { userId: 'u2', name: 'Sam Durand', color: '#aa3344' },
        { userId: 'u3', name: 'Léa Bernard', color: '#2255aa' },
      ]),
    )
    const presence = page.getByRole('list', { name: '2 autres personnes connectées' })
    await expect(presence.getByRole('listitem', { name: 'Sam Durand' })).toHaveAttribute(
      'title',
      'Sam Durand',
    )
    await expect(presence.getByRole('listitem', { name: 'Léa Bernard' })).toBeVisible()
  })

  test('le titre se modifie en place, Entrée enregistre et Échap abandonne', async ({ page }) => {
    const state = await installSpacesApi(page)
    await page.goto(OPEN)

    await page.getByRole('button', { name: 'Modifier le titre : Accueil' }).click()
    await page.getByLabel('Titre de la page').fill('Accueil renommé')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil renommé' })).toBeVisible()
    expect(state.sent[`PATCH /pages/${PAGE_IDS.home}`]?.[0]).toEqual({ title: 'Accueil renommé' })

    await page.getByRole('button', { name: 'Modifier le titre : Accueil renommé' }).click()
    await page.getByLabel('Titre de la page').fill('Autre')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil renommé' })).toBeVisible()
    expect(state.sent[`PATCH /pages/${PAGE_IDS.home}`]).toHaveLength(1)
  })

  test("une connexion en lecture seule le dit, sans barre d'outils ni saisie", async ({ page }) => {
    await installSpacesApi(page)
    await page.addInitScript(() => {
      ;(window as unknown as { __JALON_FAKE_COLLAB__: object }).__JALON_FAKE_COLLAB__ = {
        readOnly: true,
      }
    })
    await page.goto(OPEN)

    await expect(page.getByText('Lecture seule', { exact: true })).toBeVisible()
    await expect(editor(page)).toHaveAttribute('contenteditable', 'false')
    await expect(toolbar(page)).toHaveCount(0)
  })

  test("sans le droit de modifier : titre fixe, pas d'outils, pas de restrictions ni d'archivage", async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    state.pages.find((p) => p.id === PAGE_IDS.home)!.permissions = READER
    await page.goto(OPEN)

    await expect(page.getByRole('button', { name: /Modifier le titre/ })).toHaveCount(0)
    await expect(toolbar(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Actions sur la page' }).click()
    await expect(page.getByRole('menuitem', { name: 'Exporter en Markdown' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Imprimer' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Restrictions' })).toHaveCount(0)
    await expect(page.getByRole('menuitem', { name: 'Archiver' })).toHaveCount(0)
  })

  test('un contenu à vérifier prévient les éditeurs', async ({ page }) => {
    const state = await installSpacesApi(page)
    state.pages.find((p) => p.id === PAGE_IDS.home)!.contentFlagged = true
    await page.goto(OPEN)

    await expect(page.getByText(/ne forme pas un document valide/)).toBeVisible()
  })

  test("l'export Markdown demande la route d'export", async ({ page }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)

    await page.getByRole('button', { name: 'Actions sur la page' }).click()
    const request = page.waitForRequest(`**/api/pages/${PAGE_IDS.home}/export.md`)
    await page.getByRole('menuitem', { name: 'Exporter en Markdown' }).click()
    expect((await request).method()).toBe('GET')
  })

  test("à l'impression, la coque et l'arbre disparaissent, le titre reste", async ({ page }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeVisible()

    await page.emulateMedia({ media: 'print' })
    await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeHidden()
    await expect(page.getByRole('navigation', { name: 'Arbre des pages' })).toBeHidden()
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeVisible()
    await expect(toolbar(page)).toBeHidden()
  })

  test("l'archivage propose les sous-pages ; une page qui en a ne s'archive pas seule", async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    await page.goto(OPEN)

    await page.getByRole('button', { name: 'Actions sur la page' }).click()
    await page.getByRole('menuitem', { name: 'Archiver' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Archiver Accueil ?' })
    await dialog.getByRole('button', { name: 'Archiver' }).click()
    await expect(dialog.getByText(/Cette page a des sous-pages/)).toBeVisible()
    await expect(
      dialog.getByRole('checkbox', { name: 'Archiver aussi les sous-pages' }),
    ).toBeChecked()

    await dialog.getByRole('button', { name: 'Archiver' }).click()
    await expect(page).toHaveURL(/\/espaces\/WIKI$/)
    expect(state.sent[`POST /pages/${PAGE_IDS.home}/archive`]?.[1]).toEqual({ withChildren: true })
  })

  test("un sous-arbre qui garde une page protégée ne s'archive pas", async ({ page }) => {
    const state = await installSpacesApi(page, { hidden: [PAGE_IDS.procedures] })
    await page.goto(OPEN)

    await page.getByRole('button', { name: 'Actions sur la page' }).click()
    await page.getByRole('menuitem', { name: 'Archiver' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Archiver Accueil ?' })
    await dialog.getByRole('button', { name: 'Archiver' }).click()
    await dialog.getByRole('button', { name: 'Archiver' }).click()

    await expect(dialog.getByText(/Des pages situées en dessous sont protégées/)).toBeVisible()
    expect(state.pages.find((p) => p.id === PAGE_IDS.home)?.archivedAt).toBeNull()
  })

  test('une page archivée est en lecture seule et se restaure', async ({ page }) => {
    const state = await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.archivedOld}`)

    await expect(
      page.getByText('Cette page est archivée : elle est en lecture seule.'),
    ).toBeVisible()
    await expect(toolbar(page)).toHaveCount(0)
    await expect(page.getByText('Contenu de Ancienne page')).toBeVisible()
    await page.getByRole('button', { name: 'Restaurer la page' }).click()
    await expect
      .poll(() => state.pages.find((p) => p.id === PAGE_IDS.archivedOld)?.archivedAt)
      .toBeNull()
  })
})

test.describe('codes de fermeture de la co-édition', () => {
  test('4401 : la session a pris fin, avec la sortie vers la connexion', async ({ page }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'connected')

    await controls(page, (api) => api.close(4401))
    await expect(
      page.getByText('Votre session a pris fin. Reconnectez-vous pour continuer.'),
    ).toBeVisible()
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'stopped')
    await expect(editor(page)).toHaveAttribute('contenteditable', 'false')
    await expect(page.getByRole('button', { name: 'Se reconnecter' })).toBeVisible()
  })

  test("4403 : la page n'est plus accessible, avec le retour à l'espace", async ({ page }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'connected')

    await controls(page, (api) => api.close(4403))
    await expect(page.getByText("Cette page n'est plus accessible")).toBeVisible()
    await expect(editor(page)).toHaveCount(0)
    await page.getByRole('button', { name: "Retour à l'espace" }).click()
    await expect(page).toHaveURL(/\/espaces\/WIKI$/)
  })

  test("4403 après la conversion de la page en dossier : l'écran passe à la liste du dossier, sans erreur", async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    await page.goto(OPEN)
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'connected')

    state.pages.find((candidate) => candidate.id === PAGE_IDS.home)!.kind = 'folder'
    await controls(page, (api) => api.close(4403))

    await expect(page.getByRole('button', { name: 'Nouvelle page' })).toBeVisible()
    await expect(editor(page)).toHaveCount(0)
    await expect(page.getByText("Cette page n'est plus accessible")).toHaveCount(0)
    await expect(page).toHaveURL(new RegExp(`${PAGE_IDS.home}$`))
  })

  test("le signal de reprise d'une version affiche un avis bref et garde l'éditeur utilisable", async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'connected')

    await controls(page, (api) => api.restored())

    await expect(
      page.getByText('Cette page a été restaurée à une version antérieure'),
    ).toBeVisible()
    await expect(editor(page)).toHaveAttribute('contenteditable', 'true')
  })

  test('4409 : le droit de modifier est perdu, la reconnexion se fait en lecture seule et le dit', async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'connected')

    await controls(page, (api) => {
      api.close(4409)
      api.authenticate(true)
    })
    await expect(page.getByText('Votre droit de modifier cette page a été retiré')).toBeVisible()
    await expect(page.getByText('Lecture seule', { exact: true })).toBeVisible()
    await expect(editor(page)).toHaveAttribute('contenteditable', 'false')
    await expect(toolbar(page)).toHaveCount(0)
  })

  test('4413 : la taille permise est expliquée, sans nouvelle tentative', async ({ page }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'connected')

    await controls(page, (api) => api.close(4413))
    await expect(page.getByText(/trop volumineuse pour être enregistrée/)).toBeVisible()
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'stopped')
  })

  test('4429 : un serveur plein se réessaie plus tard, sans arrêt', async ({ page }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'connected')
    const before = await controls(page, (api) => api.connections)

    await controls(page, (api) => api.close(4429))
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'reconnecting')
    await expect(page.getByText(/Connexion perdue : reconnexion en cours/)).toBeVisible()
    await expect
      .poll(() => controls(page, (api) => api.connections), { timeout: 8000 })
      .toBe(before + 1)
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'connected')
  })

  test('les tentatives épuisées arrêtent la connexion et proposent de réessayer', async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'connected')
    const before = await controls(page, (api) => api.connections)

    await controls(page, (api) => api.giveUp())
    await expect(page.getByText(/La connexion à la page n'aboutit pas/)).toBeVisible()
    await page.getByRole('button', { name: 'Réessayer' }).click()
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'connected')
    expect(await controls(page, (api) => api.connections)).toBe(before + 1)
  })

  test('hors ligne : la saisie est suspendue, puis reprend au retour du réseau', async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'connected')

    await page.evaluate(() => window.dispatchEvent(new Event('offline')))
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'offline')
    await expect(page.getByText(/Vous êtes hors ligne/)).toBeVisible()
    await expect(editor(page)).toHaveAttribute('contenteditable', 'false')

    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect(badge(page)).toHaveAttribute('data-collab-status', 'connected')
    await expect(editor(page)).toHaveAttribute('contenteditable', 'true')
  })
})
