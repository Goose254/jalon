import type { Page, Route } from '@playwright/test'

/** Réglages de l'API simulée du compte. */
export type AccountApiOptions = {
  /** Mode de connexion du compte */
  signInMethod?: 'local' | 'gitlab'
  /** Statut de DELETE /account/passkeys/:id : 204 par défaut */
  removePasskeyStatus?: number
  /** Connexion unique offerte : absente par défaut ; `linked` ou `unlinked` selon l'état du compte */
  sso?: 'unlinked' | 'linked'
  /** Statut de DELETE /account/identity : 204 par défaut */
  removeIdentityStatus?: number
  /** Ce que la page du profil propose pour l'adresse : le changement est offert par défaut */
  emailChange?: 'available' | 'mail_unconfigured' | 'no_password'
  /** Statut de POST /account/email/confirm : 204 par défaut */
  confirmEmailStatus?: number
  /** Le compte ne se connecte que par le fournisseur : pas de mot de passe ni de second facteur */
  providerOnly?: boolean
}

/** Ce que l'API simulée a reçu et l'état qu'elle tient. */
export type AccountApi = {
  /** Corps JSON reçus, par `MÉTHODE /chemin` */
  sent: Record<string, unknown[]>
  /** Références des sessions encore ouvertes */
  sessions: string[]
  /** Identifiants des clés d'accès restantes */
  passkeys: string[]
  /** Préférences de notification du compte */
  preferences: {
    kinds: Record<string, { inApp: boolean; email: boolean }>
    digest: boolean
  }
  /** Profil du compte : noms, couleur d'avatar et adresse */
  profile: Record<string, unknown>
  /** Préférences d'affichage du compte */
  display: Record<string, unknown>
  /** Le prochain PATCH des préférences est refusé (500) */
  failPreferenceNext: boolean
  /** Le compte est associé au fournisseur de connexion unique */
  identityLinked: boolean
  /** Identifiants des assistants connectés encore actifs */
  assistants: string[]
  /** Fin de validité de l'authentification récente de la session (ISO), ou null */
  recentAuthUntil: string | null
  /** Le compte a un mot de passe */
  passwordSet: boolean
  /** Octets de la dernière image d'avatar reçue, ou null */
  avatarImage: Buffer | null
}

/** Les assistants connectés du compte, par identifiant. */
const ASSISTANTS = {
  'a1-0000': {
    clientName: 'Claude Code',
    access: 'write',
    limits: {
      projects: [{ id: 'p1', key: 'ALPHA', name: 'Projet Alpha' }],
      spaces: [],
    },
    createdAt: '2026-11-20T08:00:00.000Z',
    expiresAt: '2027-02-18T08:00:00.000Z',
    lastUsedAt: '2026-11-30T08:00:00.000Z',
    lastUsedIp: '203.0.113.24',
  },
}

const ME = {
  id: 'u1',
  email: 'camille.laurent@example.com',
  displayName: 'Camille Laurent',
  isInstanceAdmin: false,
  instancePermissions: [],
  avatarColor: null,
  avatar: { kind: 'initials' },
  preferences: {
    timeZone: null,
    dateFormat: null,
    theme: null,
    startPage: 'projects',
    fontScale: null,
    density: null,
    shortcutsEnabled: null,
  },
}

const FIREFOX: string =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0'
const SAFARI: string =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const CHROME: string =
  'Mozilla/5.0 (X11; Ubuntu; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'

const SESSIONS = {
  r1: {
    userAgent: FIREFOX,
    ip: '203.0.113.24',
    lastSeenAt: new Date().toISOString(),
    current: true,
  },
  r2: {
    userAgent: SAFARI,
    ip: '198.51.100.7',
    lastSeenAt: '2026-11-12T18:12:00.000Z',
    current: false,
  },
  r3: {
    userAgent: CHROME,
    ip: '203.0.113.88',
    lastSeenAt: '2026-11-10T09:30:00.000Z',
    current: false,
  },
}

const PASSKEYS: Record<string, { name: string; createdAt: string; lastUsedAt: string | null }> = {
  k1: {
    name: 'Ordinateur portable',
    createdAt: '2026-05-12T09:00:00.000Z',
    lastUsedAt: '2026-11-15T18:00:00.000Z',
  },
  k2: { name: 'Clé de sécurité', createdAt: '2026-05-12T09:00:00.000Z', lastUsedAt: null },
}

/** Page où le fournisseur simulé renvoie après l'association. */
const PAGE_RETURN: string = '/compte/securite?sso=lie'

/** Page où le fournisseur simulé renvoie après une nouvelle authentification. */
const PAGE_REAUTH: string = '/compte/securite?sso=confirme'

/** PNG de 1 pixel : ce que la route des images d'avatar sert quand aucune image n'a été envoyée. */
const PIXEL: Buffer = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

const json = (route: Route, status: number, body: unknown = {}): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

/** Simule l'API du compte par interception de /api : aucune base ni aucun serveur. */
export const mockAccountApi = async (
  page: Page,
  options: AccountApiOptions = {},
): Promise<AccountApi> => {
  const state: AccountApi = {
    sent: {},
    sessions: ['r1', 'r2', 'r3'],
    passkeys: ['k1', 'k2'],
    preferences: {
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
    profile: {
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
      instanceRoles: [],
      emailChange: options.emailChange ?? 'available',
    },
    display: { ...ME.preferences },
    failPreferenceNext: false,
    identityLinked: options.sso === 'linked',
    assistants: ['a1-0000'],
    recentAuthUntil: null,
    passwordSet: options.providerOnly !== true,
    avatarImage: null,
  }
  const method = options.signInMethod ?? 'local'
  // Les noms se renomment : chaque simulation part des siens.
  const passkeys: typeof PASSKEYS = structuredClone(PASSKEYS)

  await page.route(
    (url: URL): boolean => url.pathname.startsWith('/api/'),
    async (route: Route): Promise<void> => {
      const request = route.request()
      const path: string = new URL(request.url()).pathname.replace('/api', '')
      const key: string = `${request.method()} ${path}`
      const isJson: boolean = (request.headers()['content-type'] ?? '').includes('json')
      const body: string | null = isJson ? request.postData() : null
      if (body !== null) {
        ;(state.sent[key] ??= []).push(JSON.parse(body))
      }

      if (key === 'GET /auth/me') {
        return json(route, 200, {
          ...ME,
          displayName: state.profile['displayName'],
          avatarColor: state.profile['avatarColor'],
          avatar: state.profile['avatar'],
          preferences: state.display,
        })
      }
      if (key === 'GET /account/profile') {
        return json(route, 200, state.profile)
      }
      if (key === 'PATCH /account/profile') {
        Object.assign(state.profile, JSON.parse(body ?? '{}'))
        state.profile['avatar'] = state.profile['avatarColor']
          ? { kind: 'initials', color: state.profile['avatarColor'] }
          : { kind: 'initials' }
        const preferred = (state.profile['preferredName'] as string | null) || null
        state.profile['preferredName'] = preferred
        state.profile['displayName'] =
          preferred ??
          `${String(state.profile['firstName'])} ${String(state.profile['lastName'])}`.trim()

        return json(route, 200, state.profile)
      }
      if (key === 'POST /account/email/change') {
        return json(route, 202, { requested: true })
      }
      if (key === 'POST /account/email/confirm') {
        const status: number = options.confirmEmailStatus ?? 204
        if (status === 204) {
          state.sessions = ['r1']
        }

        return route.fulfill({ status })
      }
      if (key === 'GET /account/preferences') {
        return json(route, 200, state.display)
      }
      if (key === 'PATCH /account/preferences') {
        Object.assign(state.display, JSON.parse(body ?? '{}'))

        return json(route, 200, state.display)
      }
      if (key === 'GET /account/security') {
        return json(route, 200, {
          signInMethod: method,
          passwordPolicy: { minLength: 12, maxLength: 200 },
          passwordSet: state.passwordSet,
          totpEnrolled: options.providerOnly !== true && method === 'local',
          passkeyCount: state.passkeys.length,
          recoveryCodesLeft: options.providerOnly !== true && method === 'local' ? 7 : 0,
          signInMethods: { password: state.passwordSet, provider: options.sso !== undefined },
          recentAuthUntil:
            state.recentAuthUntil !== null && new Date(state.recentAuthUntil) > new Date()
              ? state.recentAuthUntil
              : null,
        })
      }
      if (key === 'GET /auth/methods') {
        return json(route, 200, {
          password: true,
          gitlab: options.sso !== undefined,
          ssoLabel: 'Notre GitLab',
        })
      }
      if (key === 'GET /account/identity') {
        return json(route, 200, {
          linked: state.identityLinked
            ? { provider: 'gitlab', username: 'camille', linkedAt: '2026-11-20T09:00:00.000Z' }
            : null,
        })
      }
      if (key === 'POST /account/identity/link') {
        // Le fournisseur est simulé : il renvoie aussitôt vers la page du compte, compte associé.
        state.identityLinked = true

        return json(route, 200, { url: `${new URL(request.url()).origin}${PAGE_RETURN}` })
      }
      if (key === 'POST /account/identity/reauth') {
        // Le fournisseur est simulé : il renvoie aussitôt vers la page du compte, identité confirmée.
        state.recentAuthUntil = new Date(Date.now() + 5 * 60_000).toISOString()

        return json(route, 200, { url: `${new URL(request.url()).origin}${PAGE_REAUTH}` })
      }
      if (key === 'PUT /account/avatar') {
        const { preset } = JSON.parse(request.postData() ?? '{}') as { preset: string }
        state.profile['avatar'] = { kind: 'preset', preset }

        return route.fulfill({ status: 204 })
      }
      if (key === 'PUT /account/avatar/image') {
        state.avatarImage = request.postDataBuffer()
        state.profile['avatar'] = { kind: 'image', version: 1 }

        return route.fulfill({ status: 204 })
      }
      if (key === 'DELETE /account/avatar') {
        state.profile['avatar'] = { kind: 'initials' }

        return route.fulfill({ status: 204 })
      }
      if (key.startsWith('GET /avatars/')) {
        return route.fulfill({
          status: 200,
          contentType: 'image/png',
          body: state.avatarImage ?? PIXEL,
        })
      }
      if (key === 'DELETE /account/identity') {
        const status: number = options.removeIdentityStatus ?? 204
        if (status === 204) {
          state.identityLinked = false
        }

        return route.fulfill({ status })
      }
      if (key === 'GET /account/notifications') {
        return json(route, 200, state.preferences)
      }
      if (key === 'PATCH /account/notifications') {
        if (state.failPreferenceNext) {
          state.failPreferenceNext = false

          return json(route, 500)
        }
        const change = JSON.parse(body ?? '{}') as {
          kinds?: Record<string, Partial<{ inApp: boolean; email: boolean }>>
          digest?: boolean
        }
        for (const [kind, channels] of Object.entries(change.kinds ?? {})) {
          Object.assign(state.preferences.kinds[kind] ?? {}, channels)
        }
        if (change.digest !== undefined) {
          state.preferences.digest = change.digest
        }

        return json(route, 200, state.preferences)
      }
      if (key === 'GET /account/passkeys') {
        return json(
          route,
          200,
          state.passkeys.map((id: string) => ({
            id,
            transports: [],
            ...passkeys[id],
          })),
        )
      }
      if (key === 'GET /account/sessions') {
        return json(route, 200, {
          sessions: state.sessions.map((ref: string) => ({
            ref,
            method,
            createdAt: '2026-11-01T08:00:00.000Z',
            ...SESSIONS[ref as keyof typeof SESSIONS],
          })),
        })
      }
      if (key === 'POST /account/password') {
        state.sessions = ['r1']
        state.passwordSet = true
        state.recentAuthUntil = null

        return route.fulfill({ status: 204 })
      }
      if (key === 'POST /account/totp/start') {
        return json(route, 200, {
          secret: 'JBSWY3DPEHPK3PXP',
          otpauthUri: 'otpauth://totp/Jalon:camille.laurent@example.com?secret=JBSWY3DPEHPK3PXP',
        })
      }
      if (key === 'POST /account/totp/confirm') {
        return route.fulfill({ status: 204 })
      }
      if (key === 'POST /account/recovery-codes/regenerate') {
        return json(route, 200, {
          recoveryCodes: Array.from({ length: 10 }, (_: unknown, i: number) => `neuf${i}-abcde`),
        })
      }
      if (key.startsWith('PATCH /account/passkeys/')) {
        const id: string = key.split('/').pop() ?? ''
        const { name } = JSON.parse(body ?? '{}') as { name: string }
        const stored = passkeys[id]
        if (stored !== undefined) {
          stored.name = name
        }

        return route.fulfill({ status: 204 })
      }
      if (key.startsWith('DELETE /account/passkeys/')) {
        const status: number = options.removePasskeyStatus ?? 204
        if (status === 204) {
          state.passkeys = state.passkeys.filter((id: string) => id !== key.split('/').pop())
        }

        return route.fulfill({ status })
      }
      if (key.startsWith('DELETE /account/sessions/')) {
        state.sessions = state.sessions.filter((ref: string) => ref !== key.split('/').pop())

        return route.fulfill({ status: 204 })
      }
      if (key === 'GET /account/assistants') {
        return json(route, 200, {
          enabled: true,
          connections: state.assistants.map((id: string) => ({
            id,
            ...ASSISTANTS[id as keyof typeof ASSISTANTS],
          })),
        })
      }
      if (key.startsWith('DELETE /account/assistants/')) {
        state.assistants = state.assistants.filter((id: string) => id !== key.split('/').pop())

        return route.fulfill({ status: 204 })
      }
      if (key === 'POST /account/sessions/revoke-others') {
        const revoked: number = state.sessions.length - 1
        const revokedAssistants: number = state.assistants.length
        state.sessions = ['r1']
        state.assistants = []

        return json(route, 200, { revoked, revokedAssistants })
      }

      return json(route, 404)
    },
  )

  return state
}
