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
  projectMembers: '/projets/:projectId/membres',
  projectWorkflow: '/projets/:projectId/workflow',
  projectFields: '/projets/:projectId/champs',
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
  members: 'membres',
  workflow: 'workflow',
  fields: 'champs',
  versions: 'versions',
  epics: 'epics',
  roadmap: 'feuille-de-route',
} as const

/** Chemin de la page d'un projet : par défaut son onglet des tickets, éventuellement un autre onglet. */
export const projectPath = (projectId: string, tab: string = PROJECT_TABS.tickets): string =>
  `/projets/${projectId}/${tab}`

/** Chemin d'un ticket d'un projet. */
export const ticketPath = (projectId: string, number: number): string =>
  `/projets/${projectId}/tickets/${number}`

/** Chemin de la page d'une version d'un projet. */
export const versionPath = (projectId: string, versionId: string): string =>
  `/projets/${projectId}/versions/${versionId}`

/** Chemin du lien court d'un ticket par sa clé. */
export const ticketShortPath = (key: string): string => `/t/${encodeURIComponent(key)}`
