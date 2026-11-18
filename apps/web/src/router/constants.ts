export const ROUTES = {
  signIn: '/connexion',
  invitation: '/invitation/:token',
  home: '/',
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
  adminUsers: '/administration/utilisateurs',
  adminAudit: '/administration/journal',
  adminRoles: '/administration/roles',
  adminGroups: '/administration/groupes',
  adminGrants: '/administration/accords',
  adminProjects: '/administration/projets',
  adminIntegrations: '/administration/integrations',
  accountSecurity: '/compte/securite',
  ticketShort: '/t/:key',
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
} as const

/** Sections de la zone des paramètres d'un projet, sous l'onglet « Paramètres ». */
export const PROJECT_SETTINGS = {
  general: 'general',
  members: 'membres',
  workflow: 'workflow',
  fields: 'champs',
  gitlab: 'gitlab',
} as const

/** Adresses d'avant la zone des paramètres : elles redirigent vers la section qui les remplace. */
export const LEGACY_PROJECT_TABS: Record<string, string> = {
  membres: PROJECT_SETTINGS.members,
  workflow: PROJECT_SETTINGS.workflow,
  champs: PROJECT_SETTINGS.fields,
}

/** Chemin de la page d'un projet : par défaut son onglet des tickets, éventuellement un autre onglet. */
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
