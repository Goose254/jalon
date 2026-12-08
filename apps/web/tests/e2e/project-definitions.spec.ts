import { installSettingsApi, MANAGER_KEYS, PROJECT_IDS } from '@tests/e2e/support/settingsApi'
import { expect, test } from '@tests/e2e/support/test'

const WORKFLOW = `/projets/${PROJECT_IDS.alpha}/parametres/workflow`
const FIELDS = `/projets/${PROJECT_IDS.alpha}/parametres/champs`
const BASE = `/projects/${PROJECT_IDS.alpha}`

test.describe('workflow : statuts', () => {
  test('liste les statuts avec leur catégorie en toutes lettres et leurs tickets', async ({
    page,
  }) => {
    await installSettingsApi(page)
    await page.goto(WORKFLOW)

    const table = page.getByRole('table', { name: 'Statuts du projet' })
    await expect(table.getByRole('row', { name: /À faire/ })).toContainText('3 tickets')
    await expect(table.getByRole('row', { name: /^En cours/ })).toContainText('2 tickets')
    await expect(table.getByRole('row', { name: /Terminé/ })).toContainText('5 tickets')
    await expect(page.getByText('Aucun bouton ne les annule')).toBeVisible()
  })

  test('ajoute un statut et refuse un nom déjà pris sur le champ du nom', async ({ page }) => {
    const state = await installSettingsApi(page)
    await page.goto(WORKFLOW)

    await page.getByRole('button', { name: 'Ajouter un statut' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter un statut' })
    await dialog.getByLabel('Nom').fill('Livré')
    await dialog.getByLabel('Catégorie').selectOption({ label: 'Terminé' })
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('row', { name: /Livré/ })).toBeVisible()
    expect(state.sent[`POST ${BASE}/workflow/statuses`]?.at(-1)).toEqual({
      name: 'Livré',
      category: 'done',
    })

    await page.getByRole('button', { name: 'Ajouter un statut' }).click()
    await dialog.getByLabel('Nom').fill('Livré')
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog.getByText('Ce nom est déjà utilisé dans ce projet')).toBeVisible()
  })

  test('réordonne par les boutons, au clavier', async ({ page }) => {
    const state = await installSettingsApi(page)
    await page.goto(WORKFLOW)

    const up = page.getByRole('button', { name: 'Monter Relecture' })
    await up.focus()
    await page.keyboard.press('Enter')

    await expect
      .poll(() =>
        state.sent[`PATCH ${BASE}/workflow/statuses/50000000-0000-4000-8000-000000000004`]?.at(-1),
      )
      .toEqual({ position: 1 })
    const names = page
      .getByRole('table', { name: 'Statuts du projet' })
      .locator('tbody tr td:first-child')
    await expect(names).toHaveText(['À faire', 'Relecture', 'En cours', 'Terminé'])
    await expect(page.getByRole('button', { name: 'Monter À faire' })).toBeDisabled()
  })

  test('supprime un statut en choisissant celui qui reçoit ses tickets', async ({ page }) => {
    await installSettingsApi(page)
    await page.goto(WORKFLOW)

    await page.getByRole('button', { name: 'Supprimer le statut À faire' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Supprimer le statut « À faire » ?' })
    await expect(dialog).toContainText('suppression est immédiate et définitive')
    await dialog.getByRole('button', { name: 'Supprimer' }).click()
    await expect(dialog.getByText('Choisissez le statut qui reçoit les tickets.')).toBeVisible()

    await dialog.getByLabel(/3 tickets sont dans ce statut/).selectOption({ label: 'En cours' })
    await dialog.getByRole('button', { name: 'Supprimer' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('row', { name: /À faire/ })).toHaveCount(0)
    await expect(page.getByRole('row', { name: /^En cours/ })).toContainText('5 tickets')
  })

  test('explique le refus du dernier statut terminé', async ({ page }) => {
    await installSettingsApi(page)
    await page.goto(WORKFLOW)

    await page.getByRole('button', { name: 'Supprimer le statut Terminé' }).click()
    const dialog = page.getByRole('alertdialog')
    await dialog.getByLabel(/5 tickets sont dans ce statut/).selectOption({ label: 'En cours' })
    await dialog.getByRole('button', { name: 'Supprimer' }).click()
    await expect(dialog.getByRole('alert')).toContainText('seul statut de la catégorie Terminé')

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await page.getByRole('button', { name: 'Modifier le statut Terminé' }).click()
    const edit = page.getByRole('dialog', { name: 'Modifier le statut' })
    await edit.getByLabel('Catégorie').selectOption({ label: 'En cours' })
    await edit.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(edit.getByText('seul statut de la catégorie Terminé')).toBeVisible()
  })
})

test.describe('workflow : transitions', () => {
  test("écrit les passages en toutes lettres et avertit d'un statut inatteignable", async ({
    page,
  }) => {
    await installSettingsApi(page)
    await page.goto(WORKFLOW)

    const table = page.getByRole('table', { name: 'Transitions du projet' })
    await expect(table.getByRole('row', { name: /Démarrer/ })).toContainText(
      'De À faire vers En cours',
    )
    await expect(table.getByRole('row', { name: /Terminer/ })).toContainText(
      "Depuis n'importe quel statut vers Terminé",
    )
    await expect(table.getByRole('row', { name: /Terminer/ })).toContainText(
      'Toute personne pouvant déplacer des tickets',
    )
    await expect(page.getByText('Aucune transition ne mène à « Relecture »')).toBeVisible()
    await expect(page.getByText('Sans transition qui mène à un statut')).toBeVisible()
  })

  test("ajoute une transition réservée à un rôle, ce qui lève l'avertissement", async ({
    page,
  }) => {
    const state = await installSettingsApi(page)
    await page.goto(WORKFLOW)

    await page.getByRole('button', { name: 'Ajouter une transition' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter une transition' })
    await dialog.getByLabel('Nom').fill('Relire')
    await dialog.getByLabel('Depuis').selectOption({ label: 'En cours' })
    await dialog.getByLabel('Vers').selectOption({ label: 'Relecture' })
    await dialog.getByLabel('Administrateur du projet').check()
    await expect(dialog.getByText('réservé aux rôles cochés')).toBeVisible()
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()

    await expect(dialog).toHaveCount(0)
    expect(state.sent[`POST ${BASE}/workflow/transitions`]?.at(-1)).toEqual({
      name: 'Relire',
      fromStatusId: '50000000-0000-4000-8000-000000000002',
      toStatusId: '50000000-0000-4000-8000-000000000004',
      roleIds: ['r-admin'],
    })
    const row = page
      .getByRole('table', { name: 'Transitions du projet' })
      .getByRole('row', { name: /Relire/ })
    await expect(row).toContainText('De En cours vers Relecture')
    await expect(row).toContainText('Administrateur du projet')
    await expect(page.getByText('Aucune transition ne mène à « Relecture »')).toHaveCount(0)
  })

  test('avertit quand une transition restreinte double une transition ouverte', async ({
    page,
  }) => {
    await installSettingsApi(page)
    await page.goto(WORKFLOW)

    await page.getByRole('button', { name: 'Ajouter une transition' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter une transition' })
    await dialog.getByLabel('Nom').fill('Valider')
    await dialog.getByLabel('Vers').selectOption({ label: 'Terminé' })
    await dialog.getByLabel('Chef de projet').check()
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()

    await expect(
      page.getByText('La transition restreinte « Valider » vers « Terminé » ne sert à rien'),
    ).toBeVisible()
  })

  test('supprime une transition après confirmation', async ({ page }) => {
    await installSettingsApi(page)
    await page.goto(WORKFLOW)

    await page.getByRole('button', { name: 'Supprimer la transition Rouvrir' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Supprimer la transition « Rouvrir » ?' })
    await expect(dialog).toContainText('De Terminé vers À faire')
    await dialog.getByRole('button', { name: 'Supprimer' }).click()
    await expect(page.getByRole('row', { name: /Rouvrir/ })).toHaveCount(0)
  })

  test('modifie une transition sans les droits de lire les rôles : la liste des rôles reste intacte', async ({
    page,
  }) => {
    const state = await installSettingsApi(page, { rolesForbidden: true })
    await page.goto(WORKFLOW)

    await page.getByRole('button', { name: 'Modifier la transition Démarrer' }).click()
    const dialog = page.getByRole('dialog', { name: 'Modifier la transition' })
    await expect(dialog.getByText('Vos droits ne permettent pas de lire les rôles')).toBeVisible()
    await dialog.getByLabel('Nom').fill('Commencer')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(dialog).toHaveCount(0)
    expect(state.sent[`PATCH ${BASE}/workflow/transitions/t1`]?.at(-1)).toEqual({
      name: 'Commencer',
    })
  })
})

test.describe('workflow : types', () => {
  test('liste les types avec icône, couleur et drapeau epic', async ({ page }) => {
    await installSettingsApi(page)
    await page.goto(WORKFLOW)

    const table = page.getByRole('table', { name: 'Types de ticket du projet' })
    await expect(table.getByRole('row', { name: /Epic/ })).toContainText('couleur violet')
    await expect(table.getByRole('row', { name: /Tâche/ })).toContainText('9 tickets')
  })

  test('ajoute un type, puis explique le refus de supprimer un type utilisé', async ({ page }) => {
    const state = await installSettingsApi(page)
    await page.goto(WORKFLOW)

    await page.getByRole('button', { name: 'Ajouter un type' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter un type' })
    await dialog.getByLabel('Nom').fill('Amélioration')
    await dialog.getByLabel('Icône').selectOption({ label: 'Amélioration' })
    await dialog.getByLabel('Couleur').selectOption({ label: 'Vert' })
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(page.getByRole('row', { name: /Amélioration/ })).toBeVisible()
    expect(state.sent[`POST ${BASE}/workflow/types`]?.at(-1)).toEqual({
      name: 'Amélioration',
      icon: 'improvement',
      color: 'green',
      isEpic: false,
      isSubtask: false,
    })

    await page.getByRole('button', { name: 'Supprimer le type Tâche' }).click()
    const confirm = page.getByRole('alertdialog', { name: 'Supprimer le type « Tâche » ?' })
    await confirm.getByRole('button', { name: 'Supprimer' }).click()
    await expect(confirm.getByRole('alert')).toContainText('Des tickets ont encore ce type')
  })
})

test.describe('champs', () => {
  test('liste les champs, les archivés à part', async ({ page }) => {
    await installSettingsApi(page)
    await page.goto(FIELDS)

    const table = page.getByRole('table', { name: 'Champs personnalisés du projet' })
    await expect(table.getByRole('row', { name: /Urgence/ })).toContainText('Choix unique')
    await expect(table.getByRole('row', { name: /Urgence/ })).toContainText('Obligatoire')
    await expect(table.getByRole('row', { name: /Urgence/ })).toContainText('Tous les types')
    await expect(table.getByRole('row', { name: /Référence client/ })).toContainText('Bug')
    await expect(table.getByRole('row', { name: /Ancien champ/ })).toHaveCount(0)
    const archived = page.getByRole('table', { name: 'Champs personnalisés archivés' })
    await expect(archived.getByRole('row', { name: /Ancien champ/ })).toBeVisible()
  })

  test('le tableau des champs tient dans sa carte à 1440 px, même avec un long nom et un choix multiple', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const state = await installSettingsApi(page)
    state.fields[0]!.name = 'Référence interne du client pour la facturation'
    state.fields[0]!.kind = 'multi_select'
    await page.goto(FIELDS)

    const table = page.getByRole('table', { name: 'Champs personnalisés du projet' })
    await expect(table.getByRole('row', { name: /Référence interne/ })).toContainText(
      'Choix multiple',
    )
    const sizes = await table.evaluate((element) => {
      const wrap = element.parentElement!
      const saved = element.style.width
      element.style.width = 'min-content'
      const minimum = element.getBoundingClientRect().width
      element.style.width = saved

      return {
        minimum,
        wrap: wrap.clientWidth,
        scrolls: wrap.scrollWidth > wrap.clientWidth,
      }
    })

    // Les boutons d'une ligne passent à la ligne avant que le tableau ne déborde : de la marge reste.
    expect(sizes.minimum).toBeLessThan(sizes.wrap - 100)
    expect(sizes.scrolls).toBe(false)
  })

  test('crée un champ à choix unique et rappelle que le genre est définitif', async ({ page }) => {
    const state = await installSettingsApi(page)
    await page.goto(FIELDS)

    await page.getByRole('button', { name: 'Ajouter un champ' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter un champ' })
    await expect(dialog.getByText('ne pourra plus être changé')).toBeVisible()
    await dialog.getByLabel('Nom').fill('Gravité')
    await dialog.getByLabel('Genre').selectOption({ label: 'Choix unique' })
    await dialog.getByLabel('Bug').check()
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()

    await expect(dialog).toHaveCount(0)
    expect(state.sent[`POST ${BASE}/fields`]?.at(-1)).toMatchObject({
      name: 'Gravité',
      kind: 'select',
      required: false,
      typeIds: ['60000000-0000-4000-8000-000000000003'],
    })
    const row = page
      .getByRole('table', { name: 'Champs personnalisés du projet' })
      .getByRole('row', { name: /Gravité/ })
    await expect(row).toContainText('Choix unique')
    await expect(
      row.getByRole('button', { name: 'Gérer les options du champ Gravité' }),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Ajouter un champ' }).click()
    await dialog.getByLabel('Nom').fill('Gravité')
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog.getByText('Ce nom est déjà utilisé dans ce projet')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })

  test('ajoute, archive et restaure une option', async ({ page }) => {
    const state = await installSettingsApi(page)
    await page.goto(FIELDS)

    await page.getByRole('button', { name: 'Gérer les options du champ Urgence' }).click()
    const panel = page.getByRole('dialog', { name: 'Options de « Urgence »' })
    await panel.getByLabel('Nouvelle option').fill('Moyenne')
    await panel.getByRole('button', { name: 'Ajouter' }).click()
    await expect(panel.getByRole('list', { name: 'Options proposées' })).toContainText('Moyenne')
    expect(
      state.sent[`POST ${BASE}/fields/70000000-0000-4000-8000-000000000001/options`]?.at(-1),
    ).toEqual({
      label: 'Moyenne',
    })

    await panel.getByRole('button', { name: "Archiver l'option Faible" }).click()
    const archived = panel.getByRole('list', { name: 'Options archivées' })
    await expect(archived).toContainText('Faible')
    await archived.getByRole('button', { name: "Restaurer l'option Faible" }).click()
    await expect(panel.getByRole('list', { name: 'Options proposées' })).toContainText('Faible')

    await panel.getByLabel('Nouvelle option').fill('Moyenne')
    await panel.getByRole('button', { name: 'Ajouter' }).click()
    await expect(panel.getByText('Ce nom est déjà utilisé dans ce projet')).toBeVisible()
  })

  test('renomme et réordonne une option, puis refuse de supprimer une option utilisée', async ({
    page,
  }) => {
    await installSettingsApi(page)
    await page.goto(FIELDS)

    await page.getByRole('button', { name: 'Gérer les options du champ Urgence' }).click()
    const panel = page.getByRole('dialog', { name: 'Options de « Urgence »' })
    await panel.getByRole('button', { name: "Renommer l'option Faible" }).click()
    await panel.getByLabel("Nouveau libellé de l'option Faible").fill('Basse')
    await panel.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(panel.getByRole('list', { name: 'Options proposées' })).toContainText('Basse')

    await panel.getByRole('button', { name: 'Descendre Basse' }).click()
    await expect(
      panel.getByRole('list', { name: 'Options proposées' }).getByRole('listitem').first(),
    ).toContainText('Forte')

    await panel.getByRole('button', { name: "Supprimer l'option Forte" }).click()
    const confirm = page.getByRole('alertdialog', { name: "Supprimer l'option « Forte » ?" })
    await confirm.getByRole('button', { name: 'Supprimer' }).click()
    await expect(confirm.getByRole('alert')).toContainText('Archivez-la plutôt')
    await confirm.getByRole('button', { name: 'Annuler' }).click()
    await expect(panel).toBeVisible()
  })

  test("refuse de supprimer un champ utilisé et conseille de l'archiver", async ({ page }) => {
    await installSettingsApi(page)
    await page.goto(FIELDS)

    await page.getByRole('button', { name: 'Supprimer le champ Urgence' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Supprimer le champ « Urgence » ?' })
    await dialog.getByRole('button', { name: 'Supprimer' }).click()
    await expect(dialog.getByRole('alert')).toContainText('Archivez-le plutôt')

    await dialog.getByRole('button', { name: 'Annuler' }).click()
    await page.getByRole('button', { name: 'Supprimer le champ Référence client' }).click()
    await page
      .getByRole('alertdialog', { name: 'Supprimer le champ « Référence client » ?' })
      .getByRole('button', { name: 'Supprimer' })
      .click()
    await expect(page.getByRole('row', { name: /Référence client/ })).toHaveCount(0)
  })

  test('archive puis restaure un champ', async ({ page }) => {
    await installSettingsApi(page)
    await page.goto(FIELDS)

    await page.getByRole('button', { name: 'Archiver le champ Référence client' }).click()
    const archived = page.getByRole('table', { name: 'Champs personnalisés archivés' })
    await expect(archived.getByRole('row', { name: /Référence client/ })).toBeVisible()
    await archived.getByRole('button', { name: 'Restaurer le champ Référence client' }).click()
    await expect(
      page
        .getByRole('table', { name: 'Champs personnalisés du projet' })
        .getByRole('row', { name: /Référence client/ }),
    ).toBeVisible()
  })

  test('réordonne les champs', async ({ page }) => {
    const state = await installSettingsApi(page)
    await page.goto(FIELDS)

    await page.getByRole('button', { name: 'Descendre Urgence' }).click()
    await expect
      .poll(() => state.sent[`PUT ${BASE}/fields/order`]?.at(-1))
      .toEqual({
        ids: [
          '70000000-0000-4000-8000-000000000002',
          '70000000-0000-4000-8000-000000000001',
          '70000000-0000-4000-8000-000000000003',
        ],
      })
  })
})

test.describe('droits', () => {
  test("sans les clés, aucun des deux onglets, et les adresses renvoient à l'entrée du projet", async ({
    page,
  }) => {
    await installSettingsApi(page, {
      permissions: MANAGER_KEYS.filter(
        (key: string): boolean =>
          !key.endsWith('.manage') || key.includes('members') || key.includes('settings'),
      ),
    })
    await page.goto(WORKFLOW)

    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/tableau$`))
    await page.goto(`/projets/${PROJECT_IDS.alpha}/parametres/membres`)
    const sections = page.getByRole('navigation', { name: 'Sections des paramètres' })
    await expect(sections.getByRole('link', { name: 'Workflow' })).toHaveCount(0)
    await expect(sections.getByRole('link', { name: 'Champs' })).toHaveCount(0)

    await page.goto(FIELDS)
    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/tableau$`))
  })

  test('avec les clés, les deux sections mènent à leur écran', async ({ page }) => {
    await installSettingsApi(page)
    await page.goto(WORKFLOW)

    const sections = page.getByRole('navigation', { name: 'Sections des paramètres' })
    await expect(sections.getByRole('link', { name: 'Workflow' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await sections.getByRole('link', { name: 'Champs' }).click()
    await expect(page).toHaveURL(new RegExp('/parametres/champs$'))
    await expect(page.getByRole('heading', { name: 'Champs', exact: true })).toBeVisible()
  })
})
