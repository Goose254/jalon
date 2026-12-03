import type { AuditEvent } from '@/types/admin/audit.types'
import type { AccessRequest } from '@/types/admin/requests.types'
import type { AdminUser, UserDetail } from '@/types/admin/users.types'
import { ADMIN_KEYS } from '@tests/utils/mockSession'

/** Personne connectée dans les tests d'administration. */
export const SELF_ID: string = '00000000-0000-4000-8000-000000000001'

export const SELF_ME = {
  id: SELF_ID,
  email: 'ada.admin@example.com',
  displayName: 'Ada Admin',
  isInstanceAdmin: true,
  instancePermissions: ADMIN_KEYS,
  signInMethod: 'local',
}

const NOW: number = Date.now()
const minutesAgo = (minutes: number): string => new Date(NOW - minutes * 60_000).toISOString()

export const USER_SELF: AdminUser = {
  id: SELF_ID,
  email: 'ada.admin@example.com',
  displayName: 'Ada Admin',
  firstName: 'Ada',
  lastName: 'Admin',
  jobTitle: null,
  status: 'active',
  isInstanceAdmin: true,
  createdAt: '2026-03-03T09:00:00.000Z',
  lastSignInAt: minutesAgo(5),
  signInProviders: ['local'],
  openLink: null,
}

export const USER_ACTIVE: AdminUser = {
  id: '00000000-0000-4000-8000-000000000002',
  email: 'sam.durand@example.com',
  displayName: 'Sam Durand',
  firstName: 'Sam',
  lastName: 'Durand',
  jobTitle: null,
  status: 'active',
  isInstanceAdmin: false,
  createdAt: '2026-03-10T09:00:00.000Z',
  lastSignInAt: minutesAgo(90),
  signInProviders: ['local'],
  openLink: null,
}

export const USER_INVITED: AdminUser = {
  id: '00000000-0000-4000-8000-000000000003',
  email: 'noa.invite@example.com',
  displayName: 'Noa Invite',
  firstName: 'Noa',
  lastName: 'Invite',
  jobTitle: null,
  status: 'invited',
  isInstanceAdmin: false,
  createdAt: '2026-11-14T09:00:00.000Z',
  lastSignInAt: null,
  signInProviders: [],
  openLink: {
    id: '00000000-0000-4000-8000-0000000000a1',
    purpose: 'invite',
    expiresAt: '2026-11-20T09:00:00.000Z',
  },
}

export const USER_DEACTIVATED: AdminUser = {
  id: '00000000-0000-4000-8000-000000000004',
  email: 'max.ancien@example.com',
  displayName: 'Max Ancien',
  firstName: 'Max',
  lastName: 'Ancien',
  jobTitle: null,
  status: 'deactivated',
  isInstanceAdmin: false,
  createdAt: '2026-02-01T09:00:00.000Z',
  lastSignInAt: '2026-10-01T09:00:00.000Z',
  signInProviders: ['gitlab'],
  openLink: null,
}

export const ALL_USERS: AdminUser[] = [USER_SELF, USER_ACTIVE, USER_INVITED, USER_DEACTIVATED]

export const COUNTS = { invited: 1, active: 2, deactivated: 1 }

export const detailOf = (user: AdminUser): UserDetail => ({
  user,
  factors: { passwordSet: true, totpEnrolled: true, passkeyCount: 0, recoveryCodesLeft: 7 },
  sessions: [
    {
      ref: 'session-ref-1',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0',
      ip: '203.0.113.24',
      method: 'local',
      createdAt: minutesAgo(600),
      lastSeenAt: minutesAgo(4),
    },
    {
      ref: 'session-ref-2',
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
      ip: '198.51.100.7',
      method: 'local',
      createdAt: minutesAgo(3000),
      lastSeenAt: minutesAgo(1500),
    },
  ],
})

export const PENDING_REQUEST: AccessRequest = {
  id: '00000000-0000-4000-8000-0000000000b1',
  provider: 'gitlab',
  email: 'lou.demande@example.com',
  name: 'Lou Demande',
  username: 'loudemande',
  status: 'pending',
  createdAt: minutesAgo(30),
  decidedAt: null,
  decidedBy: null,
  existingAccount: null,
}

/** Demande dont l'adresse a déjà un compte actif : l'approbation lui associe l'identité. */
export const LINKABLE_REQUEST: AccessRequest = {
  ...PENDING_REQUEST,
  id: '00000000-0000-4000-8000-0000000000b3',
  email: 'sam.durand@example.com',
  name: 'Sam D.',
  username: 'samd',
  existingAccount: {
    id: '00000000-0000-4000-8000-0000000000c1',
    displayName: 'Sam Durand',
    status: 'active',
    linkable: true,
  },
}

/** Demande dont l'adresse a un compte qui ne peut pas recevoir l'association. */
export const BLOCKED_REQUEST: AccessRequest = {
  ...LINKABLE_REQUEST,
  id: '00000000-0000-4000-8000-0000000000b4',
  email: 'noa.ferme@example.com',
  name: 'Noa F.',
  existingAccount: {
    id: '00000000-0000-4000-8000-0000000000c2',
    displayName: 'Noa Ferme',
    status: 'deactivated',
    linkable: false,
  },
}

export const DECIDED_REQUEST: AccessRequest = {
  id: '00000000-0000-4000-8000-0000000000b2',
  provider: 'gitlab',
  email: 'eli.ancien@example.com',
  name: 'Eli Ancien',
  username: null,
  status: 'refused',
  createdAt: '2026-11-01T09:00:00.000Z',
  decidedAt: '2026-11-02T09:00:00.000Z',
  decidedBy: { id: SELF_ID, displayName: 'Ada Admin' },
  existingAccount: null,
}

export const auditEvent = (index: number, overrides: Partial<AuditEvent> = {}): AuditEvent => ({
  id: `00000000-0000-4000-8000-0000000001${String(index).padStart(2, '0')}`,
  createdAt: '2026-11-16T09:12:00.000Z',
  action: 'auth.password.success',
  targetType: 'user',
  targetId: '00000000-0000-4000-8000-000000000002',
  data: null,
  ip: '203.0.113.24',
  actor: { id: SELF_ID, displayName: 'Ada Admin', email: 'ada.admin@example.com' },
  ...overrides,
})
