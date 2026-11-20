import { expect as baseExpect, type Page } from '@playwright/test'

import { EPIC, SPRINT_IDS } from '@tests/e2e/support/planningApi'
import { dragTo, drop, installBoardScreens } from '@tests/e2e/support/planningScreens'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { test } from '@tests/e2e/support/test'
import { STATUS_IDS, TYPE_IDS } from '@tests/e2e/support/ticketsData'

const BOARD = `/projets/${PROJECT_IDS.alpha}/tableau`
const MOVE = `POST /projects/${PROJECT_IDS.alpha}/board/move`

const column = (page: Page, name: string) =>
  page.getByRole('region', { name: new RegExp(`^${name}( \\d+ tickets?)?$`) })
const cards = (page: Page) => page.locator('li[id^="card-"]')
const card = (page: Page, key: string) => page.locator('li').filter({ hasText: key }).first()

// Le serveur de développement compile chaque module à la première visite : les attentes sont plus larges.
const expect = baseExpect.configure({ timeout: 12_000 })

test.use({ viewport: { width: 1440, height: 1100 } })

test.describe('tableau', () => {
  test("montre les colonnes dans l'ordre, leurs totaux et le contenu des cartes", async ({
    page,
  }) => {
    await installBoardScreens(page)
    await page.goto(BOARD)

    await expect(page.getByRole('tab', { name: 'Tableau' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(page.getByRole('heading', { level: 3 })).toHaveText([
      /À faire/,
      /En cours/,
      /Terminé/,
    ])
    const todo = column(page, 'À faire')
    await expect(todo.getByRole('listitem')).toHaveCount(3)
    await expect(page.getByRole('heading', { level: 3, name: /À faire/ })).toContainText('3')
    await expect(page.getByText('10 points')).toBeVisible()

    const first = card(page, 'ALP-1')
    await expect(first).toContainText('Maquette du portail')
    await expect(first).toContainText(EPIC.title)
    await expect(first.getByLabel('3 points')).toBeVisible()
    await expect(first.getByRole('img', { name: 'Assigné à Ada Admin' })).toBeVisible()
    await expect(first.getByRole('img', { name: 'Tâche' })).toBeVisible()
    await expect(first.getByText('Moyenne')).toBeVisible()
  })

  test('ouvre le ticket au clic sur sa carte', async ({ page }) => {
    await installBoardScreens(page)
    await page.goto(BOARD)

    await card(page, 'ALP-3').getByText('Documentation').click()
    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/tickets/3$`))
  })

  test('glisse une carte vers une colonne permise', async ({ page }) => {
    const { planning } = await installBoardScreens(page)
    await page.goto(BOARD)

    await dragTo(page, card(page, 'ALP-2'), column(page, 'En cours'))
    await drop(page)

    await expect(column(page, 'En cours').getByText('Page de connexion')).toBeVisible()
    await expect(column(page, 'À faire').getByText('Page de connexion')).toHaveCount(0)
    expect(planning.sent[MOVE]).toHaveLength(1)
    expect(planning.sent[MOVE]![0]).toMatchObject({
      issueId: planning.issues[1]!.id,
      version: 1,
      statusId: STATUS_IDS.doing,
    })
  })

  test('grise les colonnes inatteignables pendant le glisser et ne demande rien au dépôt', async ({
    page,
  }) => {
    const { planning } = await installBoardScreens(page, {
      planning: { targets: { 2: [STATUS_IDS.doing] } },
    })
    await page.goto(BOARD)

    await dragTo(page, card(page, 'ALP-2'), column(page, 'Terminé'))
    await expect(column(page, 'Terminé')).toContainText('Déplacement non autorisé')
    await expect(column(page, 'En cours')).not.toContainText('Déplacement non autorisé')
    await drop(page)

    await expect(column(page, 'À faire').getByText('Page de connexion')).toBeVisible()
    expect(planning.sent[MOVE]).toBeUndefined()
  })

  test('remet la carte et explique le refus du serveur', async ({ page }) => {
    const { planning } = await installBoardScreens(page)
    planning.moveFailure = { status: 409, reason: 'transition_not_allowed' }
    await page.goto(BOARD)

    await dragTo(page, card(page, 'ALP-2'), column(page, 'En cours'))
    await drop(page)

    await expect(page.getByRole('alert')).toContainText('Le workflow ne permet pas de passer ALP-2')
    await expect(column(page, 'À faire').getByText('Page de connexion')).toBeVisible()
    await expect(column(page, 'En cours').getByText('Page de connexion')).toHaveCount(0)

    planning.moveFailure = { status: 403 }
    await dragTo(page, card(page, 'ALP-2'), column(page, 'En cours'))
    await drop(page)
    await expect(page.getByRole('alert')).toContainText('Vous ne pouvez pas déplacer ALP-2')
    await expect(column(page, 'À faire').getByText('Page de connexion')).toBeVisible()
  })

  test('recharge le tableau sur un refus « stale »', async ({ page }) => {
    const { planning } = await installBoardScreens(page)
    planning.moveFailure = { status: 409, reason: 'stale' }
    await page.goto(BOARD)
    await expect(column(page, 'À faire')).toBeVisible()
    const reads = planning.boardReads

    await dragTo(page, card(page, 'ALP-2'), column(page, 'En cours'))
    await drop(page)

    await expect(page.getByRole('alert')).toContainText("a été modifié par quelqu'un d'autre")
    await expect(column(page, 'À faire').getByText('Titre changé ailleurs')).toBeVisible()
    expect(planning.boardReads).toBeGreaterThan(reads)
  })

  test('déplace par le menu « Déplacer », au clavier, et rend le focus à la carte', async ({
    page,
  }) => {
    const { planning } = await installBoardScreens(page, {
      planning: { targets: { 3: [STATUS_IDS.done] } },
    })
    await page.goto(BOARD)

    await page.getByRole('button', { name: 'Déplacer ALP-3' }).focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Déplacer ALP-3' })
    await expect(dialog.getByRole('button', { name: 'En cours (non autorisé)' })).toBeDisabled()
    await dialog.getByRole('button', { name: 'Terminé' }).click()

    await expect(column(page, 'Terminé').getByText('Documentation')).toBeVisible()
    expect(planning.sent[MOVE]![0]).toMatchObject({ statusId: STATUS_IDS.done, at: 'bottom' })
    await expect(page.getByRole('button', { name: 'Prendre ALP-3 pour le déplacer' })).toBeFocused()
  })

  test('prend une carte au clavier et la dépose dans une autre colonne', async ({ page }) => {
    const { planning } = await installBoardScreens(page)
    await page.goto(BOARD)

    await page.getByRole('button', { name: 'Prendre ALP-2 pour le déplacer' }).focus()
    await page.keyboard.press('Space')
    await expect(page.getByText("ALP-2 : place d'origine.")).toBeAttached()
    // Le capteur clavier n'écoute les flèches qu'après un tour de minuterie : on laisse passer ce tour.
    await page.evaluate(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))
    await page.keyboard.press('ArrowRight')
    await expect(page.getByText(/ALP-2 : avant ou après ALP-5, colonne En cours/)).toBeAttached()
    await page.keyboard.press('Space')

    await expect(column(page, 'En cours').getByText('Page de connexion')).toBeVisible()
    expect(planning.sent[MOVE]![0]).toMatchObject({ statusId: STATUS_IDS.doing })
    await expect(page.getByRole('button', { name: 'Prendre ALP-2 pour le déplacer' })).toBeFocused()
  })

  test("garde les filtres dans l'adresse et les relit au rechargement", async ({ page }) => {
    await installBoardScreens(page)
    await page.goto(BOARD)

    await page.getByLabel('Responsable', { exact: true }).selectOption({ label: 'Moi' })
    await expect(page).toHaveURL(/assignee=me/)
    await expect(column(page, 'À faire').getByRole('listitem')).toHaveCount(2)

    await page.getByLabel('Titre', { exact: true }).fill('Maquette')
    await expect(page).toHaveURL(/q=Maquette/)
    await expect(column(page, 'À faire').getByRole('listitem')).toHaveCount(1)

    await page.reload()
    await expect(page.getByLabel('Responsable', { exact: true })).toHaveValue('me')
    await expect(page.getByLabel('Titre', { exact: true })).toHaveValue('Maquette')
    await expect(column(page, 'À faire').getByRole('listitem')).toHaveCount(1)

    await page.getByRole('button', { name: 'Effacer les filtres' }).click()
    await expect(page).not.toHaveURL(/assignee/)
    await expect(column(page, 'À faire').getByRole('listitem')).toHaveCount(3)

    await page.getByLabel('Type', { exact: true }).selectOption({ label: 'Bug' })
    await expect(page).toHaveURL(new RegExp(`type=${TYPE_IDS.bug}`))
    await expect(cards(page)).toHaveCount(1)
  })

  test('filtre sur plusieurs étiquettes : le ticket doit toutes les porter', async ({ page }) => {
    await installBoardScreens(page)
    await page.goto(BOARD)

    await page.getByLabel('Étiquettes', { exact: true }).fill('ux')
    await expect(page).toHaveURL(/label=ux/)
    await expect(cards(page)).toHaveCount(2)

    await page.getByLabel('Étiquettes', { exact: true }).fill('ux, urgent')
    await expect(page).toHaveURL(/label=ux%2C\+urgent/)
    await expect(cards(page)).toHaveCount(1)
    await expect(page.getByText('Maquette du portail')).toBeVisible()

    await page.reload()
    await expect(page.getByLabel('Étiquettes', { exact: true })).toHaveValue('ux, urgent')
    await expect(cards(page)).toHaveCount(1)
  })

  test('regroupe les cartes en lignes repliables, par epic puis par responsable', async ({
    page,
  }) => {
    await installBoardScreens(page)
    await page.goto(BOARD)

    await page.getByText('Par epic', { exact: true }).click()
    await expect(page).toHaveURL(/lignes=epic/)
    const lane = page.getByRole('button', { name: /ALP-9 Refonte du portail/ })
    await expect(lane).toContainText('2 tickets')
    await expect(page.getByRole('button', { name: /Sans epic/ })).toContainText('4 tickets')
    await expect(
      page.getByRole('group', { name: 'À faire, ALP-9 Refonte du portail' }),
    ).toContainText('Maquette du portail')

    await lane.click()
    await expect(lane).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByText('Maquette du portail')).toHaveCount(0)
    await lane.click()
    await expect(page.getByText('Maquette du portail')).toBeVisible()

    await page.getByText('Par responsable', { exact: true }).click()
    await expect(page.getByRole('button', { name: /Ada Admin/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /Non assigné/ })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('radio', { name: 'Par responsable' })).toBeChecked()
  })

  test('dit combien de cartes ne sont pas affichées, avec un lien vers la liste', async ({
    page,
  }) => {
    const { planning } = await installBoardScreens(page)
    planning.beyond[STATUS_IDS.todo] = 12
    await page.goto(BOARD)

    await expect(page.getByText('12 tickets de plus ne sont pas affichés.')).toBeVisible()
    await page.getByRole('link', { name: 'Voir dans la liste' }).click()
    await expect(page).toHaveURL(new RegExp(`/tickets\\?status=${STATUS_IDS.todo}`))
  })

  test('avec les sprints, nomme le sprint actif ; sans sprint actif, renvoie au backlog', async ({
    page,
  }) => {
    const { planning } = await installBoardScreens(page, { sprints: true })
    await page.goto(BOARD)

    const banner = page.getByRole('group', { name: 'Sprint actif' })
    await expect(banner).toContainText('Sprint 1')
    await expect(banner).toContainText('du 9 novembre 2026 au 20 novembre 2026')
    await expect(banner.getByRole('progressbar', { name: 'Avancement du sprint' })).toBeVisible()
    await expect(cards(page)).toHaveCount(2)

    planning.sprints[0]!.state = 'closed'
    await page.reload()
    await expect(page.getByText("Aucun sprint n'est actif")).toBeVisible()
    await page.getByRole('link', { name: 'Planifier un sprint dans le backlog' }).click()
    await expect(page).toHaveURL(new RegExp('/backlog$'))
    expect(SPRINT_IDS.one).toBeTruthy()
  })

  test("sans le droit de classer, la colonne d'origine ne reçoit pas la carte", async ({
    page,
  }) => {
    const { planning } = await installBoardScreens(page, {
      permissions: ['project.read', 'issue.transition'],
    })
    await page.goto(BOARD)

    await dragTo(page, card(page, 'ALP-2'), column(page, 'À faire'), 'bottom')
    await expect(column(page, 'À faire')).toContainText('Déplacement non autorisé')
    await drop(page)
    expect(planning.sent[MOVE]).toBeUndefined()
  })

  test('un projet illisible affiche la page « introuvable »', async ({ page }) => {
    await installBoardScreens(page)
    await page.goto(`/projets/${PROJECT_IDS.hidden}/tableau`)

    await expect(page.getByRole('heading', { name: /introuvable/i })).toBeVisible()
  })
})
