import { type Page } from '@playwright/test'

import { mockAccountApi } from '@tests/e2e/support/accountApi'
import { installAdminApi } from '@tests/e2e/support/adminApi'
import { installGitlabApi } from '@tests/e2e/support/gitlabApi'
import { populatedDevelopment } from '@tests/e2e/support/gitlabData'
import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installSettingsApi } from '@tests/e2e/support/settingsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens, installTicketScreens } from '@tests/e2e/support/ticketsApi'

const P = `/projets/${PROJECT_IDS.alpha}`

type Heading = { level: number; text: string; size: string }

/** Les titres de la zone principale, dans l'ordre du document, une fois les données chargées. */
const outline = async (page: Page): Promise<Heading[]> => {
  await page.waitForLoadState('networkidle')

  return page.evaluate(() =>
    [...document.querySelectorAll('#contenu h1, #contenu h2, #contenu h3, #contenu h4')].map(
      (heading) => ({
        level: Number(heading.tagName.slice(1)),
        text: (heading.textContent ?? '').trim(),
        size: getComputedStyle(heading).fontSize,
      }),
    ),
  )
}

/** Taille de chaque niveau, la même sur toutes les pages. */
const SIZES: Record<number, string> = { 2: '22px', 3: '17px', 4: '14px' }

/** Écran, installation du faux serveur, adresse et, pour un onglet de projet, `true`. */
const screens: [string, (page: Page) => Promise<unknown>, string, boolean][] = [
  ['tickets', installPlanningScreens, `${P}/tickets`, false],
  ['tableau', (page) => installBoardScreens(page), `${P}/tableau`, true],
  [
    'tableau avec sprint',
    (page) => installBoardScreens(page, { sprints: true }),
    `${P}/tableau`,
    true,
  ],
  ['backlog', (page) => installBoardScreens(page, { sprints: true }), `${P}/backlog`, true],
  ['versions', installPlanningScreens, `${P}/versions`, true],
  ['epics', installPlanningScreens, `${P}/epics`, true],
  ['feuille de route', installPlanningScreens, `${P}/feuille-de-route`, true],
  ['aperçu', installPlanningScreens, `${P}/apercu`, true],
  ['paramètres, général', installSettingsApi, `${P}/parametres/general`, true],
  ['paramètres, membres', installSettingsApi, `${P}/parametres/membres`, true],
  ['paramètres, workflow', installSettingsApi, `${P}/parametres/workflow`, true],
  ['paramètres, champs', installSettingsApi, `${P}/parametres/champs`, true],
  [
    'paramètres, GitLab',
    async (page) => {
      await installSettingsApi(page)
      await installGitlabApi(page)
    },
    `${P}/parametres/gitlab`,
    true,
  ],
  [
    'administration, intégrations',
    async (page) => {
      await installProjectsApi(page, { instancePermissions: ['instance.integrations.manage'] })
      await installGitlabApi(page)
    },
    '/administration/integrations',
    false,
  ],
  [
    'ticket, développement',
    async (page) => {
      await installTicketScreens(page)
      await installGitlabApi(page, { development: { 2: populatedDevelopment() } })
    },
    `${P}/tickets/2?tab=development`,
    true,
  ],
  ['administration, utilisateurs', installAdminApi, '/administration/utilisateurs', false],
  ['administration, journal', installAdminApi, '/administration/journal', false],
  ['compte, sécurité', mockAccountApi, '/compte/securite', true],
  ['compte, profil', mockAccountApi, '/compte/profil', true],
  ['compte, notifications', mockAccountApi, '/compte/notifications', true],
  ['compte, préférences', mockAccountApi, '/compte/preferences', true],
  ['mes tickets', installPlanningScreens, '/mes-tickets', false],
  ['ticket', installTicketScreens, `${P}/tickets/2`, true],
]

test.use({ viewport: { width: 1440, height: 900 } })

test.describe('titres de section', () => {
  for (const [name, install, path, sectioned] of screens) {
    test(`${name} : un seul h1, aucun niveau sauté, une taille par niveau`, async ({ page }) => {
      await install(page)
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)

      const headings = await outline(page)
      expect(headings[0]!.level).toBe(1)
      expect(headings.filter((heading) => heading.level === 1)).toHaveLength(1)
      headings.slice(1).forEach((heading, index) => {
        expect(heading.level, `${heading.text} après ${headings[index]!.text}`).toBeLessThanOrEqual(
          headings[index]!.level + 1,
        )
        expect(heading.size, heading.text).toBe(SIZES[heading.level])
      })
      // Un onglet ou une section s'ouvre sur un h2.
      if (sectioned) {
        expect(headings[1]?.level).toBe(2)
      }
    })
  }
})
