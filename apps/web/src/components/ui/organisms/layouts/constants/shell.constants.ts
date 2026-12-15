// -- Imports internes --
import type { NavEntry, ThemeChoice } from '@/components/ui/organisms/types/layout.types'
import { PROJECT_SETTINGS, PROJECT_TABS, ROUTES } from '@/router/constants'

/** Entrées du groupe « Espace de travail » : Accueil, Projets, Mes tickets et Documents. */
export const WORKSPACE_NAV: readonly NavEntry[] = [
  { labelKey: 'shell.nav.home', icon: 'home', to: ROUTES.dashboard },
  { labelKey: 'shell.nav.projects', icon: 'folder', to: ROUTES.projects },
  { labelKey: 'shell.nav.mine', icon: 'check', to: ROUTES.myTickets },
  { labelKey: 'shell.nav.documents', icon: 'doc', to: ROUTES.spaces },
]

/** Entrées du groupe « Administration » : chacune n'apparaît qu'avec la permission d'instance qui l'ouvre. */
export const ADMIN_NAV: readonly NavEntry[] = [
  {
    labelKey: 'shell.nav.users',
    icon: 'users',
    to: ROUTES.adminUsers,
    permission: 'instance.users.manage',
  },
  {
    labelKey: 'shell.nav.audit',
    icon: 'audit',
    to: ROUTES.adminAudit,
    permission: 'instance.audit.read',
  },
  {
    labelKey: 'shell.nav.roles',
    icon: 'key',
    to: ROUTES.adminRoles,
    permission: 'instance.roles.manage',
  },
  {
    labelKey: 'shell.nav.groups',
    icon: 'users',
    to: ROUTES.adminGroups,
    permission: 'instance.groups.manage',
  },
  {
    labelKey: 'shell.nav.grants',
    icon: 'lock',
    to: ROUTES.adminGrants,
    permission: 'instance.roles.manage',
  },
  {
    labelKey: 'shell.nav.allProjects',
    icon: 'folder',
    to: ROUTES.adminProjects,
    permission: 'instance.projects.administer',
  },
  {
    labelKey: 'shell.nav.allSpaces',
    icon: 'doc',
    to: ROUTES.adminSpaces,
    permission: 'instance.projects.administer',
  },
  {
    labelKey: 'shell.nav.pageOrphans',
    icon: 'lock',
    to: ROUTES.adminPageOrphans,
    permission: 'instance.projects.administer',
  },
  {
    labelKey: 'shell.nav.integrations',
    icon: 'gitlab',
    to: ROUTES.adminIntegrations,
    permission: 'instance.integrations.manage',
  },
  {
    labelKey: 'shell.nav.serviceAccounts',
    icon: 'key',
    to: ROUTES.adminServiceAccounts,
    permission: 'instance.service_accounts.manage',
  },
  {
    labelKey: 'shell.nav.guests',
    icon: 'users',
    to: ROUTES.adminGuests,
    permission: 'instance.users.manage',
  },
  {
    labelKey: 'shell.nav.settings',
    icon: 'monitor',
    to: ROUTES.adminSettings,
    permission: 'instance.settings.manage',
  },
]

/** Clés de traduction du fil d'Ariane de chaque route de la coque. */
export const CRUMB_KEYS: Record<string, readonly string[]> = {
  [ROUTES.home]: ['shell.crumbs.home'],
  [ROUTES.dashboard]: ['shell.crumbs.home'],
  [ROUTES.adminUsers]: ['shell.crumbs.administration', 'shell.crumbs.users'],
  [ROUTES.adminAudit]: ['shell.crumbs.administration', 'shell.crumbs.audit'],
  [ROUTES.adminRoles]: ['shell.crumbs.administration', 'shell.crumbs.roles'],
  [ROUTES.adminGroups]: ['shell.crumbs.administration', 'shell.crumbs.groups'],
  [ROUTES.adminGrants]: ['shell.crumbs.administration', 'shell.crumbs.grants'],
  [ROUTES.adminProjects]: ['shell.crumbs.administration', 'shell.crumbs.allProjects'],
  [ROUTES.adminIntegrations]: ['shell.crumbs.administration', 'shell.crumbs.integrations'],
  [ROUTES.adminServiceAccounts]: ['shell.crumbs.administration', 'shell.crumbs.serviceAccounts'],
  [ROUTES.adminSpaces]: ['shell.crumbs.administration', 'shell.crumbs.allSpaces'],
  [ROUTES.adminPageOrphans]: ['shell.crumbs.administration', 'shell.crumbs.pageOrphans'],
  [ROUTES.adminSettings]: ['shell.crumbs.administration', 'shell.crumbs.settings'],
  [ROUTES.adminGuests]: ['shell.crumbs.administration', 'shell.crumbs.guests'],
  [ROUTES.spaces]: ['shell.crumbs.documents'],
  [ROUTES.projects]: ['shell.crumbs.projects'],
  [ROUTES.myTickets]: ['shell.crumbs.mine'],
  [ROUTES.account]: ['shell.crumbs.account'],
  [ROUTES.accountProfile]: ['shell.crumbs.account', 'shell.crumbs.profile'],
  [ROUTES.accountSecurity]: ['shell.crumbs.account', 'shell.crumbs.security'],
  [ROUTES.accountNotifications]: ['shell.crumbs.account', 'shell.crumbs.accountNotifications'],
  [ROUTES.accountPreferences]: ['shell.crumbs.account', 'shell.crumbs.accountPreferences'],
}

/** Libellé de chaque onglet d'un projet dans le fil d'Ariane : clé de traduction, espace de noms compris. */
export const PROJECT_CRUMB_KEYS: Record<string, string> = {
  [PROJECT_TABS.tickets]: 'projects:tabs.tickets',
  [PROJECT_TABS.board]: 'planning:tabs.board',
  [PROJECT_TABS.backlog]: 'planning:tabs.backlog',
  [PROJECT_TABS.versions]: 'releases:tabs.versions',
  [PROJECT_TABS.epics]: 'releases:tabs.epics',
  [PROJECT_TABS.roadmap]: 'releases:tabs.roadmap',
  [PROJECT_TABS.calendar]: 'releases:tabs.calendar',
  [PROJECT_TABS.documents]: 'projects:tabs.documents',
  [PROJECT_TABS.overview]: 'projects:tabs.overview',
  [PROJECT_TABS.reports]: 'overview:tabs.reports',
  [PROJECT_TABS.settings]: 'projects:tabs.settings',
}

/** Libellé de chaque section des paramètres d'un projet dans le fil d'Ariane. */
export const SETTINGS_CRUMB_KEYS: Record<string, string> = {
  [PROJECT_SETTINGS.general]: 'projects:settingsNav.general',
  [PROJECT_SETTINGS.members]: 'projects:settingsNav.members',
  [PROJECT_SETTINGS.workflow]: 'projects:settingsNav.workflow',
  [PROJECT_SETTINGS.fields]: 'projects:settingsNav.fields',
  [PROJECT_SETTINGS.automation]: 'projects:settingsNav.automation',
  [PROJECT_SETTINGS.gitlab]: 'projects:settingsNav.gitlab',
  [PROJECT_SETTINGS.webhooks]: 'projects:settingsNav.webhooks',
}

/** Choix de thème : clair, sombre, ou celui du système. */
export const THEME_CHOICES: readonly ThemeChoice[] = [
  { value: 'light', labelKey: 'shell.userMenu.themeLight', icon: 'sun' },
  { value: 'dark', labelKey: 'shell.userMenu.themeDark', icon: 'moon' },
  { value: 'auto', labelKey: 'shell.userMenu.themeAuto', icon: 'monitor' },
]
