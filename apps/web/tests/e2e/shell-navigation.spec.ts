import { type Locator, type Page } from '@playwright/test'

import { installAdminApi } from '@tests/e2e/support/adminApi'
import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens } from '@tests/e2e/support/ticketsApi'

const BASE = `/projets/${PROJECT_IDS.alpha}`
const nav = (page: Page): Locator => page.getByRole('navigation', { name: 'Navigation principale' })
const link = (page: Page, name: string): Locator =>
  nav(page).getByRole('link', { name, exact: true })

/** Ce que l'on voit de chaque entrée : le jalon (visible, décalage horizontal) et le fond (opacité). */
const state = (
  page: Page,
): Promise<{ name: string; marker: boolean; shift: number; pill: number }[]> =>
  nav(page)
    .locator('a')
    .evaluateAll((links) =>
      links.map((a) => {
        const marker = a.querySelector('[class*="navMarker"]')!
        const pill = a.querySelector('[class*="navPill"]')!

        return {
          name: (a.textContent ?? '').trim(),
          marker: getComputedStyle(marker).visibility === 'visible',
          shift: Math.round(new DOMMatrixReadOnly(getComputedStyle(marker).transform).m41) || 0,
          pill: Number(getComputedStyle(pill).opacity),
        }
      }),
    )

/** Vrai quand un repère visible recouvre l'étiquette d'un groupe. */
const coversLabel = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const labels = [...document.querySelectorAll('nav [class*="groupLabel"]')].map((label) =>
      label.getBoundingClientRect(),
    )
    const marks = [...document.querySelectorAll('nav [class*="navMarker"], nav [class*="navPill"]')]
      .filter((mark) => {
        const style = getComputedStyle(mark)

        return style.visibility === 'visible' && Number(style.opacity) > 0
      })
      .map((mark) => mark.getBoundingClientRect())

    return marks.some((mark) =>
      labels.some(
        (label) =>
          mark.left < label.right &&
          mark.right > label.left &&
          mark.top < label.bottom &&
          mark.bottom > label.top,
      ),
    )
  })

test.use({ viewport: { width: 1440, height: 900 } })

test.describe('jalon de la navigation latérale', () => {
  test('au repos, un seul jalon et un seul fond, sur la nouvelle entrée', async ({ page }) => {
    await installAdminApi(page)
    await page.goto('/administration/utilisateurs')
    await expect(link(page, 'Utilisateurs')).toHaveAttribute('aria-current', 'page')

    const at = async (name: string): Promise<void> => {
      await expect
        .poll(async () => {
          const all = await state(page)

          return all.filter((entry) => entry.marker || entry.pill > 0).map((entry) => entry.name)
        })
        .toEqual([name])
      const all = await state(page)
      expect(all.filter((entry) => entry.marker)).toHaveLength(1)
      expect(all.filter((entry) => entry.pill > 0)).toHaveLength(1)
      expect(all.find((entry) => entry.name === name)).toMatchObject({
        marker: true,
        shift: 0,
        pill: 1,
      })
    }
    await at('Utilisateurs')

    await link(page, 'Mes tickets').click()
    await at('Mes tickets')
  })

  test('le fond se fond sans voyager, le jalon sort à gauche et rentre par la gauche', async ({
    page,
  }) => {
    await installAdminApi(page)
    await page.goto('/projets')
    await expect(link(page, 'Projets')).toHaveAttribute('aria-current', 'page')
    // Au ralenti, pour échantillonner la transition.
    await page.addStyleTag({
      content: `
        [class*="navPill"] { transition-duration: 1500ms !important; }
        [aria-current="page"] [class*="navPill"] { transition-duration: 2200ms !important; }
        [class*="navMarker"] { transition: transform 1500ms cubic-bezier(0.2, 0.7, 0.2, 1), visibility 0s linear 1500ms !important; }
        [aria-current="page"] [class*="navMarker"] { transition: transform 2200ms cubic-bezier(0.2, 0.7, 0.2, 1) 600ms, visibility 0s !important; }`,
    })

    await link(page, 'Utilisateurs').click()
    const samples: Awaited<ReturnType<typeof state>>[] = []
    for (let step = 0; step < 14; step += 1) {
      samples.push(await state(page))
      expect(await coversLabel(page)).toBe(false)
      await page.waitForTimeout(200)
    }
    const of = (name: string) => samples.map((sample) => sample.find((e) => e.name === name)!)

    // L'ancienne entrée : le fond s'efface, le jalon recule vers la gauche puis disparaît.
    const old = of('Projets')
    expect(old.some((e) => e.pill > 0 && e.pill < 1)).toBe(true)
    expect(old.some((e) => e.marker && e.shift < -2)).toBe(true)
    expect(old.at(-1)).toMatchObject({ marker: false, pill: 0 })
    // La nouvelle : le fond apparaît, le jalon arrive de la gauche jusqu'à sa place.
    const added = of('Utilisateurs')
    expect(added.some((e) => e.pill > 0 && e.pill < 1)).toBe(true)
    expect(added.some((e) => e.marker && e.shift < -2)).toBe(true)
    expect(added.at(-1)).toMatchObject({ marker: true, shift: 0, pill: 1 })
  })

  test("des clics rapprochés ne laissent qu'un jalon et qu'un fond au repos", async ({ page }) => {
    await installAdminApi(page)
    await page.goto('/projets')
    await expect(link(page, 'Projets')).toHaveAttribute('aria-current', 'page')

    await link(page, 'Mes tickets').click()
    await link(page, 'Utilisateurs').click()
    await link(page, 'Projets').click()
    await link(page, 'Rôles').click()

    await expect(link(page, 'Rôles')).toHaveAttribute('aria-current', 'page')
    await expect
      .poll(async () => {
        const all = await state(page)

        return all.filter((e) => e.marker || e.pill > 0).map((e) => e.name)
      })
      .toEqual(['Rôles'])
  })

  test("ne s'anime pas au premier affichage", async ({ page }) => {
    await installAdminApi(page)
    await page.goto('/administration/utilisateurs')
    await expect(link(page, 'Utilisateurs')).toHaveAttribute('aria-current', 'page')

    const running = await nav(page).evaluate(
      (element) =>
        element
          .getAnimations({ subtree: true })
          .filter((animation) => animation.playState === 'running').length,
    )
    expect(running).toBe(0)
    expect(await state(page)).toContainEqual(
      expect.objectContaining({ name: 'Utilisateurs', marker: true, shift: 0, pill: 1 }),
    )
  })

  test('sous prefers-reduced-motion, la nouvelle entrée est dans son état final tout de suite', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await installBoardScreens(page)
    await page.goto('/projets')
    await link(page, 'Mes tickets').click()
    await expect(link(page, 'Mes tickets')).toHaveAttribute('aria-current', 'page')

    const all = await state(page)
    expect(all.filter((e) => e.marker || e.pill > 0).map((e) => e.name)).toEqual(['Mes tickets'])
    expect(all.find((e) => e.name === 'Mes tickets')).toMatchObject({ shift: 0, pill: 1 })
    await expect(link(page, 'Mes tickets').locator('[class*="navMarker"]')).toHaveCSS(
      'transition-duration',
      '0s',
    )
  })

  test('ne propose plus « Tableaux » : les tableaux se rejoignent depuis un projet', async ({
    page,
  }) => {
    await installBoardScreens(page)
    await page.goto('/projets')

    await expect(nav(page).getByText('Tableaux')).toHaveCount(0)
    await expect(nav(page).getByText('Documents')).toBeVisible()
  })
})

test.describe("fil d'Ariane et titre du navigateur", () => {
  test('nomment le projet et la section', async ({ page }) => {
    await installPlanningScreens(page)
    await page.goto(`${BASE}/backlog`)

    const crumbs = page.getByRole('navigation', { name: "Fil d'Ariane" })
    await expect(crumbs.getByRole('listitem')).toHaveText([
      'Projets',
      'Refonte du portail',
      'Backlog',
    ])
    await expect(crumbs.getByRole('link', { name: 'Refonte du portail' })).toHaveAttribute(
      'href',
      BASE + '/tickets',
    )
    await expect(page).toHaveTitle('Backlog - Refonte du portail - Projets - Jalon')

    await page.goto(`${BASE}/parametres/membres`)
    await expect(crumbs.getByRole('listitem')).toHaveText([
      'Projets',
      'Refonte du portail',
      'Paramètres',
      'Membres',
    ])
    await expect(page).toHaveTitle('Membres - Paramètres - Refonte du portail - Projets - Jalon')
  })

  test('changent avec la page et existent sur les écrans publics', async ({ page }) => {
    await installPlanningScreens(page)
    await page.goto('/mes-tickets')
    await expect(page).toHaveTitle('Mes tickets - Jalon')
    await page.goto(`${BASE}/tickets/1`)
    await expect(page).toHaveTitle(/ALP-1 - Tickets - Refonte du portail/)
  })
})
