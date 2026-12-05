import { type Locator, type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { LAYOUT_VARIANTS, seedVariant } from '@tests/e2e/support/layoutVariants'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import {
  page as pageOf,
  PAGE_IDS,
  SEED_PAGES,
  SPACE_IDS,
  type MockPage,
} from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const DEEP: string = '60000000-0000-4000-8000-000000000099'
const LONG: Record<string, string> = {
  [PAGE_IDS.home]: "Guide des pratiques communes de l'équipe produit et de l'équipe technique",
  [PAGE_IDS.start]: 'Démarrage rapide pour les personnes qui rejoignent le projet cette année',
  [PAGE_IDS.install]: 'Installation du poste de travail et des outils de développement',
}

/** Pages de départ, aux ancêtres très longs, et une page au quatrième niveau. */
const longPages = (): MockPage[] => [
  ...SEED_PAGES().map((item: MockPage): MockPage => ({
    ...item,
    title: LONG[item.id] ?? item.title,
  })),
  pageOf(DEEP, SPACE_IDS.wiki, 'Variables', 'a', { parentId: PAGE_IDS.install }),
]

const path = (page: Page): Locator => page.getByRole('navigation', { name: 'Chemin de la page' })

/** Bord, largeur visible et largeur du contenu de chaque élément du chemin, avec son titre et son icône. */
type Crumb = {
  text: string
  title: string | null
  left: number
  right: number
  clipped: boolean
  ellipsis: boolean
  icon: number
}

const crumbs = (page: Page): Promise<Crumb[]> =>
  path(page)
    .locator('li')
    .evaluateAll((items: Element[]): Crumb[] =>
      items
        .filter((item: Element): boolean => item.checkVisibility())
        .map((item: Element): Crumb => {
          const link: HTMLElement = item.querySelector('a, button') as HTMLElement
          const label: HTMLElement = (item.querySelector('a > span') ?? link) as HTMLElement
          const rect: DOMRect = item.getBoundingClientRect()
          const icon: Element | null = item.querySelector('svg')

          return {
            text: (link.textContent ?? '').trim(),
            title: link.getAttribute('title'),
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            clipped: label.scrollWidth > label.clientWidth + 1,
            ellipsis: getComputedStyle(label).textOverflow === 'ellipsis',
            icon: icon === null ? -1 : Math.round(icon.getBoundingClientRect().width),
          }
        }),
    )

/** Position des outils de droite et du titre modifiable. */
const anchors = (page: Page): Promise<{ title: number; tools: number }> =>
  page.evaluate(() => {
    const title = document.querySelector('[class*="slimTitle"]')!.getBoundingClientRect()
    const tools = document.querySelector('[class*="slimTools"]')!.getBoundingClientRect()

    return { title: Math.round(title.width), tools: Math.round(tools.left) }
  })

for (const width of [1280, 1440, 1920]) {
  for (const variant of LAYOUT_VARIANTS) {
    test.describe(`chemin d'une page à ${width} px, ${variant.name}`, () => {
      test.use({ viewport: { width, height: 800 }, colorScheme: variant.colorScheme })

      test('les ancêtres longs se coupent par des points de suspension, les plus proches restent lisibles', async ({
        page,
      }: {
        page: Page
      }) => {
        await seedVariant(page, variant)
        await installSpacesApi(page, { pages: longPages() })
        await page.goto(`/espaces/WIKI/pages/${DEEP}`)
        await expect(path(page)).toBeVisible()
        await page.waitForTimeout(300)
        await snap(page, `breadcrumb-${width}-${variant.name}`)

        const found: Crumb[] = await crumbs(page)
        const said: string = JSON.stringify(found)
        const pathBox = (await path(page).boundingBox())!
        // Rien ne déborde du chemin : chaque élément reste dans sa boîte.
        for (const crumb of found) {
          expect(crumb.right, said).toBeLessThanOrEqual(Math.round(pathBox.x + pathBox.width) + 1)
          if (crumb.clipped) {
            expect(crumb.ellipsis, said).toBe(true)
          }
        }
        // Le parent direct garde son icône, son titre complet en infobulle et plus de place que les ancêtres lointains.
        const parent: Crumb = found[found.length - 1]!
        expect(parent.title, said).toBe(LONG[PAGE_IDS.install])
        expect(parent.icon, said).toBeGreaterThan(0)
        expect(parent.right - parent.left, said).toBeGreaterThanOrEqual(
          Math.max(...found.slice(0, -1).map((crumb: Crumb): number => crumb.right - crumb.left)),
        )
        expect(parent.right - parent.left, said).toBeGreaterThanOrEqual(48)

        // Chaque ancêtre garde son entrée ; une barre étroite (texte agrandi, densité aérée) les regroupe sous « ... ».
        const collapsed: boolean = await path(page)
          .getByRole('button', { name: 'Pages intermédiaires du chemin' })
          .isVisible()
        expect(found.map((crumb: Crumb): string => crumb.text)).toEqual(
          collapsed
            ? ['Guide interne', '', LONG[PAGE_IDS.install]]
            : ['Guide interne', LONG[PAGE_IDS.home], LONG[PAGE_IDS.start], LONG[PAGE_IDS.install]],
        )
        expect(collapsed).toBe(width === 1280 && variant.name === 'grand-aere')
        for (const crumb of found.filter((item: Crumb): boolean => item.text !== '')) {
          expect(crumb.title, said).toBe(crumb.text)
        }

        // Le titre et les outils ne bougent pas d'une page courte à une page aux ancêtres longs.
        const deep = await anchors(page)
        await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.start}`)
        await expect(path(page)).toBeVisible()
        await page.waitForTimeout(300)
        const short = await anchors(page)
        expect(deep.tools).toBe(short.tools)
        expect(deep.title).toBeGreaterThanOrEqual(128)
      })
    })
  }
}

for (const width of [360, 768]) {
  test.describe(`chemin d'une page à ${width} px`, () => {
    test.use({ viewport: { width, height: 800 } })

    test('les ancêtres intermédiaires passent dans « ... », qui les liste au clavier', async ({
      page,
    }: {
      page: Page
    }) => {
      await installSpacesApi(page, { pages: longPages() })
      await page.goto(`/espaces/WIKI/pages/${DEEP}`)
      await expect(path(page)).toBeVisible()
      await page.waitForTimeout(300)
      await snap(page, `breadcrumb-${width}`)

      const found: Crumb[] = await crumbs(page)
      const said: string = JSON.stringify(found)
      expect(found.map((crumb: Crumb): string => crumb.text)).toEqual([
        'Guide interne',
        '',
        LONG[PAGE_IDS.install],
      ])
      const pathBox = (await path(page).boundingBox())!
      for (const crumb of found) {
        expect(crumb.right, said).toBeLessThanOrEqual(Math.round(pathBox.x + pathBox.width) + 1)
      }
      const more: Locator = path(page).getByRole('button', {
        name: 'Pages intermédiaires du chemin',
      })
      await more.focus()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('menuitem')).toHaveText([
        LONG[PAGE_IDS.home]!,
        LONG[PAGE_IDS.start]!,
      ])
      await page.waitForTimeout(300)
      await snap(page, `breadcrumb-${width}-menu`)
      await page.getByRole('menuitem', { name: LONG[PAGE_IDS.start]! }).click()
      await expect(page).toHaveURL(new RegExp(PAGE_IDS.start))
    })
  })
}
