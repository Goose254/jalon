import { type Page } from '@playwright/test'

import { mockAccountApi } from '@tests/e2e/support/accountApi'
import { installAdminApi } from '@tests/e2e/support/adminApi'
import { mockAuthApi } from '@tests/e2e/support/authApi'
import { installAuthzApi } from '@tests/e2e/support/authzApi'
import { installNotificationsApi } from '@tests/e2e/support/notificationsApi'
import { installOverviewApi } from '@tests/e2e/support/overviewApi'
import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS } from '@tests/e2e/support/spacesData'
import { installPlanningScreens, installTicketScreens } from '@tests/e2e/support/ticketsApi'

/** Un écran du parcours : son nom (celui des captures), ses faux serveurs, son adresse. */
export type ResponsiveScreen = {
  name: string
  install: (page: Page) => Promise<void>
  path: string
  /** Écran public, hors de la coque : pas de navigation à vérifier */
  public?: boolean
  /** Niveau du titre principal : 1 par défaut ; la racine d'un espace n'a qu'un titre de niveau 2 */
  level?: number
}

const P = `/projets/${PROJECT_IDS.alpha}`

const planning = async (page: Page): Promise<void> => {
  await installPlanningScreens(page)
}

/** Les écrans principaux du produit, de l'accueil à la connexion. */
export const RESPONSIVE_SCREENS: readonly ResponsiveScreen[] = [
  {
    name: 'accueil',
    install: async (page) => {
      await installTicketScreens(page)
      await installNotificationsApi(page)
      await installOverviewApi(page)
    },
    path: '/accueil',
  },
  {
    name: 'projets',
    install: async (page) => void (await installProjectsApi(page)),
    path: '/projets',
  },
  { name: 'tickets', install: planning, path: `${P}/tickets` },
  {
    name: 'fiche',
    install: async (page) => void (await installTicketScreens(page)),
    path: `${P}/tickets/2`,
  },
  {
    name: 'tableau',
    install: async (page) => void (await installBoardScreens(page)),
    path: `${P}/tableau`,
  },
  {
    name: 'backlog',
    install: async (page) => void (await installBoardScreens(page, { sprints: true })),
    path: `${P}/backlog`,
  },
  { name: 'versions', install: planning, path: `${P}/versions` },
  { name: 'feuille-de-route', install: planning, path: `${P}/feuille-de-route` },
  { name: 'apercu', install: planning, path: `${P}/apercu` },
  { name: 'parametres', install: planning, path: `${P}/parametres/general` },
  { name: 'membres', install: planning, path: `${P}/parametres/membres` },
  {
    name: 'espace',
    install: async (page) => void (await installSpacesApi(page)),
    path: '/espaces/WIKI',
    level: 2,
  },
  {
    name: 'page',
    install: async (page) => void (await installSpacesApi(page)),
    path: `/espaces/WIKI/pages/${PAGE_IDS.install}`,
  },
  { name: 'mes-tickets', install: planning, path: '/mes-tickets' },
  {
    name: 'profil',
    install: async (page) => void (await mockAccountApi(page)),
    path: '/compte/profil',
  },
  {
    name: 'securite',
    install: async (page) => void (await mockAccountApi(page)),
    path: '/compte/securite',
  },
  {
    name: 'preferences',
    install: async (page) => void (await mockAccountApi(page)),
    path: '/compte/preferences',
  },
  {
    name: 'utilisateurs',
    install: async (page) => void (await installAdminApi(page)),
    path: '/administration/utilisateurs',
  },
  {
    name: 'roles',
    install: async (page) => void (await installAuthzApi(page)),
    path: '/administration/roles',
  },
  {
    name: 'connexion',
    install: async (page) => void (await mockAuthApi(page, { gitlab: true })),
    path: '/connexion',
    public: true,
  },
]
