export const ROUTES = {
  signIn: '/connexion',
  invitation: '/invitation/:token',
  home: '/',
  projects: '/projets',
  project: '/projets/:projectId',
  projectSettings: '/projets/:projectId/parametres',
  projectMembers: '/projets/:projectId/membres',
  adminUsers: '/administration/utilisateurs',
  adminAudit: '/administration/journal',
  adminRoles: '/administration/roles',
  adminGroups: '/administration/groupes',
  adminGrants: '/administration/accords',
  adminProjects: '/administration/projets',
  accountSecurity: '/compte/securite',
} as const

/** Segments des onglets de la page d'un projet. */
export const PROJECT_TABS = { overview: '', settings: 'parametres', members: 'membres' } as const

/** Chemin de la page d'un projet, éventuellement sur un onglet. */
export const projectPath = (projectId: string, tab: string = PROJECT_TABS.overview): string =>
  tab === '' ? `/projets/${projectId}` : `/projets/${projectId}/${tab}`
