import type {
  AccessBinding,
  AdminGroup,
  AdminProject,
  AdminRole,
  GroupDetail,
  PermissionArea,
} from '@/types/admin/authz.types'

export const ROLE_VIEWER: AdminRole = {
  id: 'role-viewer',
  slug: 'project-viewer',
  name: 'Project viewer',
  scope: 'project',
  isSystem: true,
  keys: ['project.read'],
  grantCount: 3,
}

export const ROLE_CUSTOM: AdminRole = {
  id: 'role-custom',
  slug: 'custom-aa11',
  name: 'Relecteur',
  scope: 'project',
  isSystem: false,
  keys: ['project.read', 'issue.create'],
  grantCount: 2,
}

export const ROLE_ADMIN: AdminRole = {
  id: 'role-admin',
  slug: 'instance-admin',
  name: 'Instance admin',
  scope: 'instance',
  isSystem: true,
  keys: ['instance.roles.manage'],
  grantCount: 1,
}

export const ROLES: AdminRole[] = [ROLE_VIEWER, ROLE_CUSTOM, ROLE_ADMIN]

export const CATALOGUE: PermissionArea[] = [
  {
    area: 'issue',
    keys: [
      { key: 'issue.create', scopes: ['project'] },
      { key: 'issue.future', scopes: ['project'] },
    ],
  },
  { area: 'project', keys: [{ key: 'project.read', scopes: ['project'] }] },
  { area: 'instance', keys: [{ key: 'instance.roles.manage', scopes: ['instance'] }] },
]

export const GROUP_TEAM: AdminGroup = { id: 'group-team', name: 'Equipe projet', memberCount: 2 }

export const GROUP_DETAIL: GroupDetail = {
  group: GROUP_TEAM,
  members: [
    { id: 'u-sam', displayName: 'Sam Durand', email: 'sam.durand@example.com', status: 'active' },
    { id: 'u-noa', displayName: 'Noa Invite', email: 'noa.invite@example.com', status: 'invited' },
  ],
  grants: [
    {
      id: 'g1',
      role: { id: 'role-admin', slug: 'instance-admin', name: 'x', isSystem: true },
      scope: 'instance',
      project: null,
      space: null,
      grantedAt: '2026-04-01T09:00:00.000Z',
    },
    {
      id: 'g2',
      role: { id: 'role-viewer', slug: 'project-viewer', name: 'x', isSystem: true },
      scope: 'project',
      project: null,
      space: null,
      grantedAt: '2026-04-02T09:00:00.000Z',
    },
  ],
}

export const BINDING_USER: AccessBinding = {
  id: 'b-user',
  principalType: 'user',
  principalId: 'u-sam',
  name: 'Sam Durand',
  email: 'sam.durand@example.com',
  active: true,
  memberCount: null,
  role: { id: 'role-admin', slug: 'instance-admin', name: 'x', isSystem: true },
  selfGranted: false,
  grantedAt: '2026-03-03T09:00:00.000Z',
}

export const BINDING_GROUP: AccessBinding = {
  ...BINDING_USER,
  id: 'b-group',
  principalType: 'group',
  principalId: 'group-team',
  name: 'Equipe projet',
  email: null,
  memberCount: 12,
}

export const PROJECT_ALPHA: AdminProject = {
  id: 'p-alpha',
  key: 'ALPHA',
  name: 'Projet Alpha',
  lead: { id: 'u-sam', displayName: 'Sam Durand' },
  memberCount: 4,
  archived: false,
}

export const PROJECT_OLD: AdminProject = {
  id: 'p-old',
  key: 'OLDIE',
  name: 'Ancien projet',
  lead: null,
  memberCount: 1,
  archived: true,
}
