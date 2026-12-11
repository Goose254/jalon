/** Identifiants fixes des données fictives. */
export const PROJECT_IDS = {
  alpha: '10000000-0000-4000-8000-000000000001',
  beta: '10000000-0000-4000-8000-000000000002',
  gamma: '10000000-0000-4000-8000-000000000003',
  hidden: '10000000-0000-4000-8000-0000000000ff',
}

export const ME_ID = '00000000-0000-4000-8000-000000000001'

export const ALL_PROJECT_KEYS = [
  'project.read',
  'project.settings.manage',
  'project.members.manage',
  'project.archive',
  'issue.create',
  'sprint.manage',
]

export type MockProject = {
  id: string
  key: string
  name: string
  description: string
  category: string | null
  lead: { id: string; displayName: string } | null
  archivedAt: string | null
  createdAt: string
  sprintsEnabled: boolean
  timeTrackingEnabled: boolean
  /** Onglet d'ouverture choisi par le projet */
  entryTab: string
  permissions: string[]
}

export type MockMember = {
  id: string
  principalType: 'user' | 'group' | 'service_account'
  principalId: string
  name: string
  email: string | null
  active: boolean
  memberCount: number | null
  role: { id: string; slug: string; name: string; isSystem: boolean }
  selfGranted: boolean
  grantedAt: string
}

export const ROLES = [
  { id: 'r-viewer', slug: 'project-viewer', name: 'Viewer', isSystem: true },
  { id: 'r-member', slug: 'project-member', name: 'Member', isSystem: true },
  { id: 'r-lead', slug: 'project-lead', name: 'Lead', isSystem: true },
  { id: 'r-admin', slug: 'project-admin', name: 'Admin', isSystem: true },
]

export const member = (
  id: string,
  name: string,
  role: (typeof ROLES)[number],
  over: Partial<MockMember> = {},
): MockMember => ({
  id,
  principalType: 'user',
  principalId: `20000000-0000-4000-8000-${id.padStart(12, '0')}`,
  name,
  email: `${name.toLowerCase().replace(' ', '.')}@example.com`,
  active: true,
  memberCount: null,
  role,
  selfGranted: false,
  grantedAt: '2026-05-04T09:00:00.000Z',
  ...over,
})

export const project = (
  id: string,
  key: string,
  name: string,
  over: Partial<MockProject> = {},
): MockProject => ({
  id,
  key,
  name,
  description: '',
  category: null,
  lead: { id: ME_ID, displayName: 'Ada Admin' },
  archivedAt: null,
  createdAt: '2026-04-02T09:00:00.000Z',
  sprintsEnabled: false,
  timeTrackingEnabled: false,
  entryTab: 'board',
  permissions: ALL_PROJECT_KEYS,
  ...over,
})
