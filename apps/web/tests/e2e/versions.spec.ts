import { type Page } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installReleasesApi, VERSION_IDS } from '@tests/e2e/support/releasesApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens, installPlanningScreens } from '@tests/e2e/support/ticketsApi'

const LIST = `/projets/${PROJECT_IDS.alpha}/versions`
const API = `/projects/${PROJECT_IDS.alpha}/versions`

const open = async (page: Page, path: string = LIST) => {
  const state = await installPlanningScreens(page)
  await page.goto(path)

  return state.releases
}

const rowOf = (page: Page, name: string) =>
  page.getByRole('row').filter({ has: page.getByRole('link', { name, exact: true }) })

const menu = async (page: Page, name: string, item: string): Promise<void> => {
  await page.getByRole('button', { name: `Actions sur la version ${name}` }).click()
  await page.getByRole('menuitem', { name: item }).click()
}

test.describe('liste des versions', () => {
  test('range en trois groupes, les publiées et les archivées repliées', async ({ page }) => {
    await open(page)

    const toggles = page.getByRole('button', { name: /(Masquer|Afficher) les versions/ })
    await expect(toggles).toHaveCount(3)
    await expect(
      page.getByRole('button', { name: 'Masquer les versions : À venir' }),
    ).toHaveAttribute('aria-expanded', 'true')
    await expect(
      page.getByRole('button', { name: 'Afficher les versions : Publiées' }),
    ).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByText('À venir (2)')).toBeVisible()
    await expect(page.getByText('Publiées (1)')).toBeVisible()
    await expect(page.getByText('Archivées (1)')).toBeVisible()

    await expect(page.getByRole('table', { name: 'Versions : À venir' })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Versions : Publiées' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: '1.0', exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: 'Afficher les versions : Publiées' }).click()
    await expect(page.getByRole('table', { name: 'Versions : Publiées' })).toBeVisible()
    await page.getByRole('button', { name: 'Afficher les versions : Archivées' }).click()
    await expect(page.getByRole('link', { name: '0.9', exact: true })).toBeVisible()
  })

  test("dit l'avancement en mots et en chiffres, et les dates sans les décaler", async ({
    page,
  }) => {
    await open(page)

    const next = rowOf(page, '1.1')
    await expect(next.getByText('1 ticket terminé sur 3')).toBeVisible()
    await expect(next.getByText('3 points terminés sur 8')).toBeVisible()
    await expect(next.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
    await expect(next.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '3')
    await expect(next.getByText('Sortie prévue le 3 déc. 2026')).toBeVisible()

    const empty = rowOf(page, '1.2')
    await expect(empty.getByText('Aucun ticket')).toBeVisible()
    await expect(empty.getByText('Aucun point estimé')).toBeVisible()
  })

  test('crée une version, refuse un nom déjà pris', async ({ page }) => {
    const releases = await open(page)

    await page.getByRole('button', { name: 'Nouvelle version' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouvelle version' })
    await dialog.getByRole('button', { name: 'Créer' }).click()
    await expect(dialog.getByText('Le nom est obligatoire.')).toBeVisible()

    await dialog.getByLabel('Nom').fill('1.1')
    await dialog.getByRole('button', { name: 'Créer' }).click()
    await expect(dialog.getByText('Une version porte déjà ce nom dans ce projet.')).toBeVisible()
    await expect(dialog).toBeVisible()

    await dialog.getByLabel('Nom').fill('2.0')
    await dialog.getByLabel('Description').fill('Refonte complète.')
    await dialog.getByLabel('Date de début').fill('2027-03-01')
    await dialog.getByLabel('Sortie prévue').fill('2027-04-30')
    await dialog.getByRole('button', { name: 'Créer' }).click()

    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('link', { name: '2.0', exact: true })).toBeVisible()
    expect(releases.sent[`POST ${API}`]!.at(-1)).toEqual({
      name: '2.0',
      description: 'Refonte complète.',
      startDate: '2027-03-01',
      releaseDate: '2027-04-30',
    })
  })

  test('refuse une sortie avant le début et ferme la boîte avec Échap', async ({ page }) => {
    await open(page)

    await page.getByRole('button', { name: 'Nouvelle version' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouvelle version' })
    await dialog.getByLabel('Nom').fill('3.0')
    await dialog.getByLabel('Date de début').fill('2027-05-01')
    await dialog.getByLabel('Sortie prévue').fill('2027-04-30')
    await dialog.getByRole('button', { name: 'Créer' }).click()
    await expect(
      dialog.getByText('La sortie prévue ne peut pas précéder la date de début.'),
    ).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })

  test('modifie une version : seuls les champs changés partent', async ({ page }) => {
    const releases = await open(page)

    await menu(page, '1.1', 'Modifier')
    const dialog = page.getByRole('dialog', { name: 'Modifier la version' })
    await expect(dialog.getByLabel('Nom')).toHaveValue('1.1')
    await dialog.getByLabel('Sortie prévue').fill('2026-12-10')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(rowOf(page, '1.1').getByText('Sortie prévue le 10 déc. 2026')).toBeVisible()
    expect(releases.sent[`PATCH ${API}/${VERSION_IDS.next}`]).toEqual([
      { releaseDate: '2026-12-10' },
    ])
  })

  test('publie une version : dit le terminé et le non terminé, déplace les tickets non terminés', async ({
    page,
  }) => {
    const releases = await open(page)

    await menu(page, '1.1', 'Publier')
    const dialog = page.getByRole('dialog', { name: 'Publier 1.1' })
    await expect(dialog.getByText('Terminés : 1 ticket, 3 points')).toBeVisible()
    await expect(dialog.getByText('Non terminés : 2 tickets, 5 points')).toBeVisible()
    await expect(dialog.getByText('Mot de passe oublié')).toBeVisible()
    await expect(dialog.getByText("Erreur 500 à l'export")).toBeVisible()

    await dialog.getByLabel('Date de publication').fill('2026-11-03')
    await dialog.getByRole('button', { name: 'Publier la version' }).click()
    await expect(dialog.getByText("Choisissez ce qu'il en advient.")).toBeVisible()
    expect(releases.sent[`POST ${API}/${VERSION_IDS.next}/release`]).toBeUndefined()

    await dialog
      .getByLabel('Que faire des tickets non terminés ?')
      .selectOption({ label: 'Les déplacer vers une autre version' })
    await dialog.getByRole('button', { name: 'Publier la version' }).click()
    await expect(dialog.getByText('Choisissez la version de destination.')).toBeVisible()
    await dialog.getByLabel('Version de destination').selectOption({ label: '1.2' })
    await dialog.getByRole('button', { name: 'Publier la version' }).click()

    await expect(dialog).toHaveCount(0)
    expect(releases.sent[`POST ${API}/${VERSION_IDS.next}/release`]).toEqual([
      { releaseDate: '2026-11-03', unfinished: 'move', moveToVersionId: VERSION_IDS.later },
    ])
    await expect(page.getByText('À venir (1)')).toBeVisible()
    await expect(rowOf(page, '1.2').getByText('0 ticket terminé sur 2')).toBeVisible()
    await page.getByRole('button', { name: 'Afficher les versions : Publiées' }).click()
    await expect(rowOf(page, '1.1').getByText('Publiée le 3 nov. 2026')).toBeVisible()
    await expect(rowOf(page, '1.1').getByText('1 ticket terminé sur 1')).toBeVisible()
  })

  test('publie en retirant la version des tickets non terminés', async ({ page }) => {
    const releases = await open(page)

    await menu(page, '1.1', 'Publier')
    const dialog = page.getByRole('dialog', { name: 'Publier 1.1' })
    await dialog
      .getByLabel('Que faire des tickets non terminés ?')
      .selectOption({ label: 'Les retirer de toute version' })
    await dialog.getByRole('button', { name: 'Publier la version' }).click()

    await expect(dialog).toHaveCount(0)
    const body = releases.sent[`POST ${API}/${VERSION_IDS.next}/release`]!.at(-1) as Record<
      string,
      unknown
    >
    expect(body['unfinished']).toBe('clear')
    expect(body['moveToVersionId']).toBeUndefined()
    expect(body['releaseDate']).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  test('affiche le refus unfinished_tickets quand des tickets sont arrivés entre-temps, puis demande le traitement', async ({
    page,
  }) => {
    const releases = await open(page)

    await menu(page, '1.2', 'Publier')
    const dialog = page.getByRole('dialog', { name: 'Publier 1.2' })
    await expect(dialog.getByText('Cette version ne contient aucun ticket.')).toBeVisible()
    releases.versionIssues[VERSION_IDS.later]!.push({
      ...releases.versionIssues[VERSION_IDS.next]![2]!,
      id: 'late',
      key: 'ALP-30',
      number: 30,
    })

    await dialog.getByRole('button', { name: 'Publier la version' }).click()
    await expect(
      dialog.getByText("Des tickets ne sont pas terminés : choisissez ce qu'il en advient"),
    ).toBeVisible()
    await expect(dialog.getByLabel('Que faire des tickets non terminés ?')).toBeVisible()
  })

  test('archive une version publiée après confirmation', async ({ page }) => {
    const releases = await open(page)

    await page.getByRole('button', { name: 'Afficher les versions : Publiées' }).click()
    await menu(page, '1.0', 'Archiver')
    const dialog = page.getByRole('dialog', { name: 'Archiver 1.0 ?' })
    await dialog.getByRole('button', { name: 'Archiver', exact: true }).click()

    await expect(page.getByText('Archivées (2)')).toBeVisible()
    await expect(page.getByText('Publiées (0)')).toBeVisible()
    expect(releases.sent[`POST ${API}/${VERSION_IDS.shipped}/archive`]).toHaveLength(1)
  })

  test('explique version_in_use quand la version porte des tickets, supprime une version vide', async ({
    page,
  }) => {
    const releases = await open(page)

    await menu(page, '1.1', 'Supprimer')
    const dialog = page.getByRole('alertdialog', { name: 'Supprimer 1.1 ?' })
    await dialog.getByRole('button', { name: 'Supprimer', exact: true }).click()
    await expect(
      dialog.getByText('Des tickets sont encore dans cette version', { exact: false }),
    ).toBeVisible()
    await dialog.getByRole('button', { name: 'Annuler' }).click()
    await expect(rowOf(page, '1.1')).toBeVisible()

    await menu(page, '1.2', 'Supprimer')
    await page
      .getByRole('alertdialog', { name: 'Supprimer 1.2 ?' })
      .getByRole('button', { name: 'Supprimer', exact: true })
      .click()
    await expect(page.getByRole('link', { name: '1.2', exact: true })).toHaveCount(0)
    expect(releases.sent[`POST ${API}`]).toBeUndefined()
  })
})

test.describe('droits et refus', () => {
  test('sans project.versions.manage : lecture seule, aucune action', async ({ page }) => {
    await installTicketScreens(page)
    await installReleasesApi(page)
    await page.goto(LIST)

    await expect(page.getByRole('link', { name: '1.1', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Nouvelle version' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Actions sur la version/ })).toHaveCount(0)
  })

  test('un refus 403 du serveur est dit sur place, la boîte reste ouverte', async ({ page }) => {
    await open(page)
    await page.route(`**/api${API}`, (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({
            status: 403,
            contentType: 'application/json',
            body: JSON.stringify({ statusCode: 403, message: 'Refus' }),
          })
        : route.fallback(),
    )

    await page.getByRole('button', { name: 'Nouvelle version' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouvelle version' })
    await dialog.getByLabel('Nom').fill('9.9')
    await dialog.getByRole('button', { name: 'Créer' }).click()

    await expect(dialog.getByRole('alert')).toContainText("Vous n'avez pas le droit")
  })

  test('une version inconnue donne une page « introuvable », sans rien révéler', async ({
    page,
  }) => {
    await open(page, `${LIST}/a0000000-0000-4000-8000-0000000000ff`)

    await expect(page.getByRole('heading', { name: 'Version introuvable' })).toBeVisible()
    await page.getByRole('button', { name: 'Versions' }).click()
    await expect(page).toHaveURL(new RegExp(`${LIST}$`))
  })
})

test.describe('page d une version', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

  test('montre la description, les dates, l avancement, les tickets et les notes de version', async ({
    page,
  }) => {
    await open(page)

    await page.getByRole('link', { name: '1.1', exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`${LIST}/${VERSION_IDS.next}$`))
    await expect(page.getByRole('heading', { level: 2, name: /1\.1/ })).toBeVisible()
    await expect(page.getByText('Connexion et accueil.')).toBeVisible()
    await expect(page.getByText('2 nov. 2026').or(page.getByText('2 novembre 2026'))).toBeVisible()
    await expect(page.getByText('3 décembre 2026')).toBeVisible()
    await expect(page.getByText('1 ticket terminé sur 3')).toBeVisible()

    const tickets = page.getByRole('table', { name: 'Tickets de la version 1.1' })
    await expect(tickets.getByRole('row')).toHaveCount(4)
    await expect(tickets.getByText('Page de connexion')).toBeVisible()

    const notes = page.getByRole('heading', { name: 'Notes de version' })
    await expect(notes).toBeVisible()
    await expect(page.getByRole('region', { name: 'Tickets de type Story' })).toContainText(
      'ALP-11',
    )
    await expect(page.getByRole('region', { name: 'Tickets de type Bug' })).toContainText('ALP-13')
  })

  test('copie les notes en Markdown : titres de types, une ligne par ticket', async ({ page }) => {
    await open(page, `${LIST}/${VERSION_IDS.next}`)

    await page.getByRole('button', { name: 'Copier en Markdown' }).click()
    await expect(page.getByRole('button', { name: 'Copié' })).toBeVisible()

    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied).toBe(
      [
        '## Story',
        '',
        '- ALP-11 Page de connexion',
        '- ALP-12 Mot de passe oublié',
        '',
        '## Bug',
        '',
        "- ALP-13 Erreur 500 à l'export",
      ].join('\n'),
    )
  })

  test('publie depuis la page et recharge l état', async ({ page }) => {
    const releases = await open(page, `${LIST}/${VERSION_IDS.later}`)

    await page.getByRole('button', { name: 'Publier', exact: true }).click()
    await page
      .getByRole('dialog', { name: 'Publier 1.2' })
      .getByRole('button', { name: 'Publier la version' })
      .click()

    await expect(page.getByRole('button', { name: 'Publier', exact: true })).toHaveCount(0)
    expect(releases.sent[`POST ${API}/${VERSION_IDS.later}/release`]).toHaveLength(1)
  })
})

test.describe('dates calendaires', () => {
  for (const timezoneId of ['Pacific/Auckland', 'America/Los_Angeles']) {
    test.describe(timezoneId, () => {
      test.use({ timezoneId })

      test(`une version publiée le 3 s affiche le 3 partout (${timezoneId})`, async ({ page }) => {
        await open(page)

        await page.getByRole('button', { name: 'Afficher les versions : Publiées' }).click()
        await expect(rowOf(page, '1.0').getByText('Publiée le 3 oct. 2026')).toBeVisible()
        await page.getByRole('link', { name: '1.0', exact: true }).click()
        await expect(page.getByText('3 octobre 2026')).toBeVisible()
      })
    })
  }
})
