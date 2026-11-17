import type { Page, Route } from '@playwright/test'

/** Réglages de l'API simulée : chaque champ pilote la réponse d'une route d'identité. */
export type AuthApiOptions = {
  /** GitLab est-il offert ? `null` simule une route absente (404) */
  gitlab?: boolean | null
  /** Seconds facteurs renvoyés après le mot de passe */
  factors?: string[]
  /** Statut de POST /auth/login : 200 par défaut */
  loginStatus?: number
  /** Statut des seconds facteurs par code : 204 par défaut */
  secondFactorStatus?: number
  /** Les seconds facteurs refusés portent le motif d'état en attente expiré : faux par défaut */
  pendingExpired?: boolean
  /** Réponse de GET /auth/invitations/:token : le statut et l'objet du lien */
  invitation?: { status: number; purpose?: 'invite' | 'reset' }
}

/** Ce que l'API simulée a reçu et l'état qu'elle tient. */
export type AuthApi = {
  /** Corps JSON reçus, par `MÉTHODE /chemin` */
  sent: Record<string, unknown[]>
  /** Détermine si la session est ouverte */
  sessionOpen: boolean
}

const ME = {
  id: 'u1',
  email: 'camille.laurent@example.com',
  displayName: 'Camille Laurent',
  isInstanceAdmin: false,
  instancePermissions: [],
}

const RECOVERY_CODES: string[] = Array.from(
  { length: 10 },
  (_: unknown, index: number): string => `code${index}-abcde`,
)

const json = (route: Route, status: number, body: unknown = {}): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

/**
 * Simule l'API d'identité par interception de /api : aucune base ni aucun serveur. La session s'ouvre
 * quand le dernier pas d'un parcours réussit, comme avec le vrai cookie.
 */
export const mockAuthApi = async (page: Page, options: AuthApiOptions = {}): Promise<AuthApi> => {
  const state: AuthApi = { sent: {}, sessionOpen: false }
  const invitation = options.invitation ?? { status: 200, purpose: 'invite' as const }

  await page.route(
    (url: URL): boolean => url.pathname.startsWith('/api/'),
    async (route: Route): Promise<void> => {
      const request = route.request()
      const path: string = new URL(request.url()).pathname.replace('/api/auth', '')
      const key: string = `${request.method()} ${path}`
      const body: string | null = request.postData()
      if (body !== null) {
        ;(state.sent[key] ??= []).push(JSON.parse(body))
      }

      switch (key) {
        case 'GET /me':
          return state.sessionOpen ? json(route, 200, ME) : json(route, 401)
        case 'GET /methods':
          return options.gitlab === null
            ? json(route, 404)
            : json(route, 200, { password: true, gitlab: options.gitlab ?? false })
        case 'POST /login':
          return json(route, options.loginStatus ?? 200, {
            factors: options.factors ?? ['totp', 'recovery'],
          })
        case 'POST /login/totp':
        case 'POST /login/recovery':
          state.sessionOpen = (options.secondFactorStatus ?? 204) === 204

          return options.pendingExpired
            ? json(route, options.secondFactorStatus ?? 401, { reason: 'pending_expired' })
            : route.fulfill({ status: options.secondFactorStatus ?? 204 })
        case 'GET /invitations/tok':
          return json(route, invitation.status, {
            email: 'antoine.lefevre@example.com',
            purpose: invitation.purpose ?? 'invite',
          })
        case 'POST /invitations/tok/password':
          return json(route, 200, { stage: 'enrollment' })
        case 'POST /enrollment/totp/start':
          return json(route, 200, {
            secret: 'JBSWY3DPEHPK3PXP',
            otpauthUri:
              'otpauth://totp/Jalon:antoine.lefevre@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Jalon',
          })
        case 'POST /enrollment/totp/confirm':
          return json(route, 200, { recoveryCodes: RECOVERY_CODES })
        case 'POST /enrollment/complete':
          state.sessionOpen = true

          return json(route, 200, ME)
        default:
          return json(route, 404)
      }
    },
  )

  return state
}
