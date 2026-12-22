export const ROUTES = {
  signIn: '/connexion',
  setup: '/installation',
  invitation: '/invitation/:token',
  home: '/',
  dashboard: '/accueil',
  projects: '/projets',
  myTickets: '/mes-tickets',
  project: '/projets/:projectId',
  projectTickets: '/projets/:projectId/tickets',
  projectTicket: '/projets/:projectId/tickets/:number',
  projectBoard: '/projets/:projectId/tableau',
  projectBacklog: '/projets/:projectId/backlog',
  projectSettings: '/projets/:projectId/parametres',
  projectSettingsGeneral: '/projets/:projectId/parametres/general',
  projectMembers: '/projets/:projectId/parametres/membres',
  projectWorkflow: '/projets/:projectId/parametres/workflow',
  projectFields: '/projets/:projectId/parametres/champs',
  projectGitlab: '/projets/:projectId/parametres/gitlab',
  projectVersions: '/projets/:projectId/versions',
  projectVersion: '/projets/:projectId/versions/:versionId',
  projectEpics: '/projets/:projectId/epics',
  projectRoadmap: '/projets/:projectId/feuille-de-route',
  projectCalendar: '/projets/:projectId/calendrier',
  adminUsers: '/administration/utilisateurs',
  adminAudit: '/administration/journal',
  adminRoles: '/administration/roles',
  adminGroups: '/administration/groupes',
  adminGrants: '/administration/accords',
  adminProjects: '/administration/projets',
  adminIntegrations: '/administration/integrations',
  adminServiceAccounts: '/administration/comptes-de-service',
  adminServiceAccount: '/administration/comptes-de-service/:accountId',
  adminSpaces: '/administration/espaces',
  adminPageOrphans: '/administration/pages-restreintes',
  adminSettings: '/administration/parametres',
  spaces: '/espaces',
  space: '/espaces/:spaceKey',
  spacePage: '/espaces/:spaceKey/pages/:pageId',
  spaceSettings: '/espaces/:spaceKey/parametres',
  projectDocuments: '/projets/:projectId/documents',
  projectDocumentPage: '/projets/:projectId/documents/:pageId',
  account: '/compte',
  accountProfile: '/compte/profil',
  accountSecurity: '/compte/securite',
  accountNotifications: '/compte/notifications',
  accountPreferences: '/compte/preferences',
  assistantConsent: '/assistant/autoriser',
  ticketShort: '/t/:key',
  adminGuests: '/administration/invites',
  guestHome: '/espace-invite',
  guestTicket: '/espace-invite/tickets/:shareId',
  guestPage: '/espace-invite/pages/:shareId',
  guestAccount: '/espace-invite/compte',
} as const

/** Segments des onglets de la page d'un projet. */
export const PROJECT_TABS = {
  tickets: 'tickets',
  board: 'tableau',
  backlog: 'backlog',
  overview: 'apercu',
  settings: 'parametres',
  versions: 'versions',
  epics: 'epics',
  roadmap: 'feuille-de-route',
  calendar: 'calendrier',
  /** Onglet de regroupement : n'a pas d'adresse propre, il ouvre les versions */
  planning: 'planification',
  documents: 'documents',
  reports: 'rapports',
} as const

/** Sections de la zone des paramètres d'un projet, sous l'onglet « Paramètres ». */
export const PROJECT_SETTINGS = {
  general: 'general',
  members: 'membres',
  workflow: 'workflow',
  fields: 'champs',
  templates: 'modeles',
  automation: 'automatisation',
  recurrences: 'recurrences',
  mail: 'courriel',
  gitlab: 'gitlab',
  webhooks: 'webhooks',
  guests: 'invites',
} as const

/** Sections de l'espace « Mon compte », sous `/compte`. */
export const ACCOUNT_SECTIONS = {
  profile: 'profil',
  security: 'securite',
  notifications: 'notifications',
  preferences: 'preferences',
} as const

/** Sections de la zone des paramètres d'un espace autonome. */
export const SPACE_SETTINGS = {
  general: 'general',
  members: 'membres',
  guests: 'invites',
} as const

/** Adresses d'avant la zone des paramètres : elles redirigent vers la section qui les remplace. */
export const LEGACY_PROJECT_TABS: Record<string, string> = {
  membres: PROJECT_SETTINGS.members,
  workflow: PROJECT_SETTINGS.workflow,
  champs: PROJECT_SETTINGS.fields,
}

/** Adresse nue d'un projet : l'entrée ouvre l'onglet que la personne a choisi dans ses préférences. */
export const projectHomePath = (projectId: string): string => `/projets/${projectId}`

/** Chemin d'un onglet d'un projet : par défaut son onglet des tickets. */
export const projectPath = (projectId: string, tab: string = PROJECT_TABS.tickets): string =>
  `/projets/${projectId}/${tab}`

/** Chemin d'une section des paramètres d'un projet ; sans section, la zone choisit la première visible. */
export const projectSettingsPath = (projectId: string, section?: string): string =>
  section === undefined
    ? projectPath(projectId, PROJECT_TABS.settings)
    : `${projectPath(projectId, PROJECT_TABS.settings)}/${section}`

/** Chemin d'un ticket d'un projet. */
export const ticketPath = (projectId: string, number: number): string =>
  `/projets/${projectId}/tickets/${number}`

/** Chemin de la page d'une version d'un projet. */
export const versionPath = (projectId: string, versionId: string): string =>
  `/projets/${projectId}/versions/${versionId}`

/** Chemin du lien court d'un ticket par sa clé. */
export const ticketShortPath = (key: string): string => `/t/${encodeURIComponent(key)}`

/** Chemin d'un espace par sa clé. */
export const spacePath = (spaceKey: string): string => `/espaces/${encodeURIComponent(spaceKey)}`

/** Chemin d'une page d'un espace : l'adresse que portent les courriels. */
export const spacePagePath = (spaceKey: string, pageId: string): string =>
  `${spacePath(spaceKey)}/pages/${encodeURIComponent(pageId)}`

/** Chemin d'une section des paramètres d'un espace autonome ; sans section, la zone choisit la première visible. */
export const spaceSettingsPath = (spaceKey: string, section?: string): string =>
  section === undefined
    ? `${spacePath(spaceKey)}/parametres`
    : `${spacePath(spaceKey)}/parametres/${section}`

/** Chemin des documents d'un projet : sa base de connaissances, éventuellement sur une page. */
export const projectDocumentsPath = (projectId: string, pageId?: string): string =>
  pageId === undefined
    ? projectPath(projectId, PROJECT_TABS.documents)
    : `${projectPath(projectId, PROJECT_TABS.documents)}/${encodeURIComponent(pageId)}`

/** Chemin d'un ticket partagé, dans l'espace invité. */
export const guestTicketPath = (shareId: string): string =>
  `${ROUTES.guestHome}/tickets/${encodeURIComponent(shareId)}`

/** Chemin d'une page partagée, dans l'espace invité. */
export const guestPagePath = (shareId: string): string =>
  `${ROUTES.guestHome}/pages/${encodeURIComponent(shareId)}`

/** Chemin du détail d'un compte de service. */
export const serviceAccountPath = (accountId: string): string =>
  `${ROUTES.adminServiceAccounts}/${encodeURIComponent(accountId)}`
