import type { FakeRoute } from '@tests/utils/authApi'

/** Compte à mot de passe, avec une application d'authentification et deux clés d'accès. */
export const LOCAL_SUMMARY: FakeRoute = {
  body: {
    signInMethod: 'local',
    passwordSet: true,
    totpEnrolled: true,
    passkeyCount: 2,
    recoveryCodesLeft: 7,
    passwordPolicy: { minLength: 12, maxLength: 200 },
  },
}

export const GITLAB_SUMMARY: FakeRoute = {
  body: {
    signInMethod: 'gitlab',
    passwordSet: false,
    totpEnrolled: false,
    passkeyCount: 0,
    recoveryCodesLeft: 0,
    signInMethods: { password: false, provider: true },
    recentAuthUntil: null,
  },
}

export const PASSKEYS: FakeRoute = {
  body: [
    {
      id: 'k1',
      name: 'Ordinateur portable',
      transports: ['internal'],
      createdAt: '2026-05-12T09:00:00.000Z',
      lastUsedAt: null,
    },
    {
      id: 'k2',
      name: 'Clé de sécurité',
      transports: ['usb'],
      createdAt: '2026-05-12T09:00:00.000Z',
      lastUsedAt: '2026-05-13T09:00:00.000Z',
    },
  ],
}

const FIREFOX: string =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0'
const SAFARI: string =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'

export const SESSIONS: FakeRoute = {
  body: {
    sessions: [
      {
        ref: 'r1',
        userAgent: FIREFOX,
        ip: '203.0.113.24',
        method: 'local',
        createdAt: '2026-11-16T08:00:00.000Z',
        lastSeenAt: '2026-11-16T09:00:00.000Z',
        current: true,
      },
      {
        ref: 'r2',
        userAgent: SAFARI,
        ip: '198.51.100.7',
        method: 'local',
        createdAt: '2026-11-10T08:00:00.000Z',
        lastSeenAt: '2026-11-12T18:12:00.000Z',
        current: false,
      },
    ],
  },
}

/** Préférences de notification d'un compte neuf : les réglages d'origine, sans résumé. */
export const NOTIFICATION_PREFERENCES: FakeRoute = {
  body: {
    kinds: {
      assigned: { inApp: true, email: true },
      mentioned: { inApp: true, email: true },
      comment: { inApp: true, email: false },
      status_changed: { inApp: true, email: false },
      page_mentioned: { inApp: true, email: true },
      automation: { inApp: true, email: true },
    },
    digest: false,
  },
}

/** Profil d'un compte à mot de passe, avec une application d'authentification et deux clés. */
export const PROFILE: FakeRoute = {
  body: {
    email: 'camille.laurent@example.com',
    displayName: 'Camille Laurent',
    firstName: 'Camille',
    lastName: 'Laurent',
    preferredName: null,
    jobTitle: 'Cheffe de projet',
    avatarColor: null,
    avatar: { kind: 'initials' },
    memberSince: '2026-03-03T09:00:00.000Z',
    signIn: {
      password: true,
      authenticator: true,
      passkeys: 2,
      provider: { linked: false, username: null },
    },
    instanceRoles: ["Administrateur de l'instance"],
    emailChange: 'available',
  },
}

/** Les lectures de la page, pour un compte à mot de passe. */
export const LOCAL_READS: Record<string, FakeRoute> = {
  'GET /api/account/security': LOCAL_SUMMARY,
  'GET /api/account/passkeys': PASSKEYS,
  'GET /api/account/sessions': SESSIONS,
  'GET /api/account/notifications': NOTIFICATION_PREFERENCES,
  'GET /api/account/assistants': { body: { enabled: true, connections: [] } },
}
