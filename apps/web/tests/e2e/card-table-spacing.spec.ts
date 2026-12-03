import { type Page } from '@playwright/test'

import { mockAccountApi } from '@tests/e2e/support/accountApi'
import { installIntegrationsApi, ACCOUNT_IDS } from '@tests/e2e/support/integrationsApi'
import { sectionOf } from '@tests/e2e/support/integrationsView'
import { installProjectsApi } from '@tests/e2e/support/projectsApi'
import { installSettingsApi, PROJECT_IDS } from '@tests/e2e/support/settingsApi'
import { expect, test } from '@tests/e2e/support/test'

type CardSpacing = {
  title: string
  /** Espace entre le bas du tableau et le premier texte qui le suit, ou null quand le tableau termine la carte */
  belowTable: number | null
  /** Espace entre le dernier texte (ou la dernière ligne du tableau) et le bas de la carte */
  toCardEnd: number
  /** Retrait du premier texte qui suit le tableau, moins celui du titre de la carte */
  insetDelta: number | null
}

type Scan = { cards: CardSpacing[]; unit: number; small: number }

/** Mesure, dans chaque carte qui porte un tableau en bord à bord, l'espace qui l'entoure. */
const scan = (page: Page): Promise<Scan> =>
  page.evaluate((): Scan => {
    // Les espacements sont des `calc` de la densité : on les lit en pixels sur une sonde.
    const pixelsOf = (variable: string): number => {
      const probe = document.createElement('i')
      probe.style.cssText = `position:absolute;visibility:hidden;width:var(${variable})`
      document.body.append(probe)
      const width = probe.getBoundingClientRect().width
      probe.remove()

      return width
    }
    const textBox = (node: Element): DOMRect => {
      const range = document.createRange()
      range.selectNodeContents(node)

      return range.getBoundingClientRect()
    }
    const cards: CardSpacing[] = []
    for (const card of document.querySelectorAll('section')) {
      const table = [...card.children].find((child) => child.querySelector(':scope > table'))
      const title = card.querySelector('h2')
      if (table === undefined || title === null) {
        continue
      }
      const cardBox = card.getBoundingClientRect()
      const after = table.nextElementSibling as HTMLElement | null
      const lastCell = [...table.querySelectorAll('tbody tr:last-child td')].at(-1)
      if (lastCell === undefined) {
        continue
      }
      cards.push({
        title: title.textContent ?? '',
        belowTable:
          after === null ? null : textBox(after).top - table.getBoundingClientRect().bottom,
        toCardEnd: cardBox.bottom - textBox(after ?? lastCell).bottom,
        insetDelta:
          after === null
            ? null
            : textBox(after).left - cardBox.left - (textBox(title).left - cardBox.left),
      })
    }

    return {
      cards,
      unit: pixelsOf('--jl-s5'),
      small: pixelsOf('--jl-s4'),
    }
  })

/** Chaque carte à tableau : du texte qui suit est séparé du tableau et aligné sur le titre ; un tableau en dernier laisse de l'air. */
const expectSpaced = ({ cards, unit, small }: Scan): void => {
  for (const card of cards) {
    if (card.belowTable === null) {
      expect(card.toCardEnd, `${card.title} : bas de la carte`).toBeGreaterThanOrEqual(small)
    } else {
      expect(card.belowTable, `${card.title} : sous le tableau`).toBeGreaterThanOrEqual(unit - 1)
      expect(card.toCardEnd, `${card.title} : bas de la carte`).toBeGreaterThanOrEqual(unit - 1)
      expect(Math.abs(card.insetDelta!), `${card.title} : retrait`).toBeLessThanOrEqual(1)
    }
  }
}

for (const width of [1440, 1280]) {
  test.describe(`espace autour d'un tableau dans une carte, à ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } })

    test('« Assistants connectés » : le texte sous le tableau a la marge et le retrait de la carte', async ({
      page,
    }) => {
      await mockAccountApi(page)
      await page.goto('/compte/securite')
      await expect(sectionOf(page, 'Assistants connectés').getByRole('table')).toBeVisible()

      const result = await scan(page)

      const assistants = result.cards.find((card) => card.title === 'Assistants connectés')!
      expect(assistants.belowTable).not.toBeNull()
      expect(assistants.belowTable!).toBeGreaterThanOrEqual(result.unit - 1)
      expect(assistants.toCardEnd).toBeGreaterThanOrEqual(result.unit - 1)
      expect(Math.abs(assistants.insetDelta!)).toBeLessThanOrEqual(1)
    })

    test('chaque carte de la page Sécurité à tableau est espacée', async ({ page }) => {
      await mockAccountApi(page)
      await page.goto('/compte/securite')
      await expect(sectionOf(page, 'Sessions actives').getByRole('table')).toBeVisible()

      const result = await scan(page)

      expect(result.cards.map((card) => card.title)).toEqual([
        'Sessions actives',
        'Assistants connectés',
      ])
      expectSpaced(result)
    })

    test('chaque carte du compte de service (administration) est espacée', async ({ page }) => {
      await installProjectsApi(page, { instancePermissions: ['instance.service_accounts.manage'] })
      await installIntegrationsApi(page)
      await page.goto(`/administration/comptes-de-service/${ACCOUNT_IDS.bot}`)
      await expect(sectionOf(page, "Jetons d'API").getByRole('table')).toBeVisible()

      const result = await scan(page)

      expect(result.cards.length).toBeGreaterThanOrEqual(2)
      expectSpaced(result)
    })

    test("chaque carte du workflow d'un projet est espacée : l'interrupteur sous les statuts garde sa marge", async ({
      page,
    }) => {
      await installSettingsApi(page)
      await page.goto(`/projets/${PROJECT_IDS.alpha}/parametres/workflow`)
      await expect(page.getByRole('table', { name: 'Statuts du projet' })).toBeVisible()

      expectSpaced(await scan(page))
    })
  })
}
