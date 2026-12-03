/* eslint-disable @typescript-eslint/no-explicit-any */
import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installActionScreens, subtaskOf } from '@tests/e2e/support/ticketActionsApi'

const TICKETS = `/projets/${PROJECT_IDS.alpha}/tickets`
const ISSUES = '/issues'
const card = (page: any, key: string) => page.locator('li').filter({ hasText: key }).first()

/** Le ticket 3 (une tâche) reçoit deux sous-tâches, dont une terminée. */
const withSubtasks = async (page: any, cascade = true) => {
  const state = await installActionScreens(page)
  state.cascade = cascade
  const parent = state.tickets.issues.find((i) => i.number === 3)!
  state.tickets.issues.push(
    subtaskOf(parent, 5, 'Écrire le plan'),
    subtaskOf(parent, 6, 'Relire le plan'),
  )

  return state
}

test.describe('sous-tâches : fiche du ticket', () => {
  test("liste les sous-tâches d'un ticket, en ajoute plusieurs à la suite avec Entrée et montre le parent d'une sous-tâche", async ({
    page,
  }) => {
    const state = await withSubtasks(page)
    await page.goto(`${TICKETS}/3`)

    const section = page.getByRole('region', { name: 'Sous-tâches' })
    await expect(section.getByRole('link', { name: 'Écrire le plan' })).toBeVisible()
    await expect(section.getByText('0 sur 2 terminées')).toBeVisible()

    const input = section.getByLabel('Titre de la sous-tâche')
    await input.fill('Première ajoutée')
    await input.press('Enter')
    await expect(section.getByRole('link', { name: 'Première ajoutée' })).toBeVisible()
    await expect(input).toHaveValue('')
    await input.fill('Deuxième ajoutée')
    await input.press('Enter')
    await expect(section.getByRole('link', { name: 'Deuxième ajoutée' })).toBeVisible()

    const bodies = (state.sent[`POST ${ISSUES}`] ?? []).map((body) => body.title)
    expect(bodies).toEqual(['Première ajoutée', 'Deuxième ajoutée'])
    expect(state.sent[`POST ${ISSUES}`]![0]).toMatchObject({ parentId: expect.any(String) })

    await section.getByRole('link', { name: 'Écrire le plan' }).click()
    await expect(page).toHaveURL(new RegExp(`/tickets/5$`))
    await expect(page.getByRole('heading', { level: 1, name: 'Écrire le plan' })).toBeVisible()
    await expect(page.getByText('Sous-tâche de').first()).toBeVisible()
    await expect(
      page.getByRole('link', { name: /ALP-3 Mettre à jour la documentation/ }).first(),
    ).toBeVisible()
    await expect(page.getByRole('region', { name: 'Sous-tâches' })).toHaveCount(0)
  })

  test('demande de confirmer avant de terminer un ticket qui a des sous-tâches ouvertes, puis les passe aussi', async ({
    page,
  }) => {
    const state = await withSubtasks(page)
    await page.goto(`${TICKETS}/3`)

    await page.getByRole('button', { name: 'Terminer' }).click()
    const dialog = page.getByRole('dialog', { name: 'Passer aussi les sous-tâches ?' })
    await expect(dialog).toContainText('2 sous-tâches ne sont pas terminées')
    await expect(dialog).toContainText('« Terminé »')

    await dialog.getByRole('button', { name: 'Passer les sous-tâches et le ticket' }).click()

    await expect(dialog).toHaveCount(0)
    await expect(page.getByText('Terminé').first()).toBeVisible()
    expect(state.sent['POST /issues/3/transitions']!.at(-1)).toMatchObject({
      confirmSubtasks: true,
    })
    await expect(
      page.getByRole('region', { name: 'Sous-tâches' }).getByText('2 sur 2 terminées'),
    ).toBeVisible()
  })

  test('explique simplement le refus quand le workflow ne permet pas de passer toutes les sous-tâches', async ({
    page,
  }) => {
    const state = await withSubtasks(page, false)
    await page.goto(`${TICKETS}/3`)

    await page.getByRole('button', { name: 'Terminer' }).click()

    const dialog = page.getByRole('dialog', { name: 'Des sous-tâches ne sont pas terminées' })
    await expect(dialog).toContainText('ne vous permet pas de toutes les passer')
    await expect(
      dialog.getByRole('button', { name: 'Passer les sous-tâches et le ticket' }),
    ).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Fermer' }).click()
    expect(state.sent['POST /issues/3/transitions']).toHaveLength(1)
  })
})

test.describe('sous-tâches : liste', () => {
  test('masque les sous-tâches par défaut, compte celles du parent et les déplie sur place', async ({
    page,
  }) => {
    await withSubtasks(page)
    await page.goto(TICKETS)

    const table = page.getByRole('table', { name: 'Tickets du projet' })
    await expect(table.getByRole('link', { name: 'Écrire le plan' })).toHaveCount(0)
    const toggle = table.getByRole('button', { name: 'Montrer les sous-tâches de ALP-3' })
    await expect(toggle).toHaveText('2')

    await toggle.click()

    await expect(table.getByRole('link', { name: 'Écrire le plan' })).toBeVisible()
    await expect(table.getByRole('link', { name: 'Écrire le plan' })).toHaveAttribute(
      'title',
      /Sous-tâche de ALP-3/,
    )
    await expect(
      table.getByRole('button', { name: 'Masquer les sous-tâches de ALP-3' }),
    ).toHaveAttribute('aria-expanded', 'true')
    await expect(page).toHaveURL(/\/tickets$/)
  })

  test('« Afficher les sous-tâches » les rend comme des lignes, et l adresse le garde', async ({
    page,
  }) => {
    await withSubtasks(page)
    await page.goto(TICKETS)

    await page.getByLabel('Afficher les sous-tâches').check()

    const table = page.getByRole('table', { name: 'Tickets du projet' })
    await expect(table.getByRole('link', { name: 'Relire le plan' })).toBeVisible()
    await expect(page).toHaveURL(/subtasks=true/)
    await expect(table.getByRole('button', { name: /Montrer les sous-tâches/ })).toHaveCount(0)
  })

  test('filtre les tickets avec ou sans sous-tâches depuis « Plus de filtres »', async ({
    page,
  }) => {
    await withSubtasks(page)
    await page.goto(`${TICKETS}?hasSubtasks=true`)

    const table = page.getByRole('table', { name: 'Tickets du projet' })
    await expect(table.getByRole('link', { name: 'Mettre à jour la documentation' })).toBeVisible()
    await expect(table.getByRole('link', { name: 'Page de connexion' })).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: /Retirer le filtre : Avec sous-tâches/ }),
    ).toBeVisible()
  })
})

test.describe('sous-tâches : tableau', () => {
  test("montre l'avancement sur la carte du parent et garde le choix de les voir en cartes", async ({
    page,
  }) => {
    const { planning } = await installBoardScreens(page)
    Object.assign(planning.issues[2] as any, { subtaskCount: 3, subtaskDone: 1 })
    const boards: string[] = []
    page.on('request', (request) => {
      if (/\/board(\?|$)/.test(request.url())) boards.push(request.url())
    })
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tableau`)

    const parent = card(page, 'ALP-3')
    await expect(parent.getByText('1/3')).toBeVisible()
    await expect(
      parent.getByRole('progressbar', { name: '1 sous-tâches terminées sur 3' }),
    ).toBeVisible()
    expect(boards.some((url) => url.includes('subtasks=true'))).toBe(false)

    await page.getByLabel('Sous-tâches en cartes').check()
    await expect.poll(() => boards.some((url) => url.includes('subtasks=true'))).toBe(true)

    await page.reload()
    await expect(page.getByLabel('Sous-tâches en cartes')).toBeChecked()
  })
})
