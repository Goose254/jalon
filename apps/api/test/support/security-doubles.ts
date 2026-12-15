import { Global, Module, UnauthorizedException } from '@nestjs/common'
import type { Type } from '@nestjs/common'

import { TEST_APP_ORIGIN, TEST_ATTACHMENTS_PATH, TEST_ENCRYPTION_KEY } from './test-env.js'
import { AuthzRepo } from '../../src/authz/authz.repo.js'
import { AuthzService } from '../../src/authz/authz.service.js'
import type { GrantRow, Snapshot } from '../../src/authz/authz.types.js'
import { SnapshotCache } from '../../src/authz/snapshot.cache.js'
import { SpaceAccessRepo } from '../../src/authz/space-access.repo.js'
import { APP_CONFIG } from '../../src/config/config.module.js'
import type { Env } from '../../src/config/env.js'
import { UserService } from '../../src/identity/user.service.js'
import type { SignInAccount } from '../../src/identity/user.types.js'
import { McpBearerAuthenticator } from '../../src/oauth/mcp-bearer.authenticator.js'
import { ProjectRefService } from '../../src/projects/project-ref.service.js'
import { RateLimitService } from '../../src/rate-limit/rate-limit.service.js'
import { ApiTokenAuthenticator } from '../../src/service-accounts/tokens/api-token-authenticator.service.js'
import { SessionService } from '../../src/session/session.service.js'
import type { Session } from '../../src/session/session.types.js'
import { GuestSwitchService } from '../../src/settings/guest-switch.service.js'

export const TEST_CONFIG: Env = {
  NODE_ENV: 'test',
  API_PORT: 3100,
  DATABASE_URL: 'postgresql://jalon:jalon@localhost:5440/jalon_test',
  VALKEY_URL: 'redis://localhost:6390/15',
  APP_ORIGIN: TEST_APP_ORIGIN,
  SESSION_COOKIE_NAME: 'jalon_sid',
  SESSION_COOKIE_SECURE: false,
  PENDING_COOKIE_NAME: 'jalon_pending',
  APP_ENCRYPTION_KEY: TEST_ENCRYPTION_KEY,
  SMTP_URL: undefined,
  MAIL_FROM: 'Jalon <jalon@localhost>',
  TRUSTED_PROXY_HOPS: 0,
  MCP_ENABLED: true,
  MCP_PERSONAL_ENABLED: true,
  MCP_PERSONAL_REDIRECT_HOSTS: [],
  MCP_PERSONAL_REGISTRATIONS_PER_HOUR: 60,
  MCP_PERSONAL_CONNECTION_DAYS: 90,
  ATTACHMENTS_PATH: TEST_ATTACHMENTS_PATH,
  ATTACHMENT_MAX_BYTES: 25 * 1024 * 1024,
  COLLAB_MAX_UPDATE_BYTES: 1_048_576,
  COLLAB_MAX_DOCUMENT_BYTES: 8_388_608,
  COLLAB_MAX_OPEN_DOCUMENTS: 200,
  COLLAB_MAX_DOCUMENTS_PER_USER: 20,
  COLLAB_STORE_DELAY_MS: 3000,
  COLLAB_UPGRADES_PER_USER: 60,
  COLLAB_UPGRADES_PER_ADDRESS: 240,
  PAGE_VERSION_MAX: 100,
  PAGE_VERSION_IDLE_MS: 600_000,
  WEBHOOK_DISABLE_AFTER: 20,
}

/** Accord d'instance du rôle d'administrateur, tel que la base le fournirait. */
export const INSTANCE_ADMIN_GRANT: GrantRow = {
  roleSlug: 'instance-admin',
  roleScope: 'instance',
  isSystem: true,
  roleKeys: [],
  scopeType: 'instance',
  scopeId: null,
}

/** Sessions et comptes en mémoire, pour exercer les gardes sans Valkey ni base. */
export class SecurityDoubles {
  readonly users = new Map<string, SignInAccount>()
  readonly sessions = new Map<string, Session>()
  readonly grants = new Map<string, GrantRow[]>()
  /** Fait échouer toute lecture des accords, comme une panne de la base. */
  failGrants = false
  /** Fait échouer toute lecture de session, comme une panne de Valkey. */
  failSessions = false
  /** Interrupteur des invités de l'instance. */
  guestsEnabled = true
  /** Requêtes d'invité encore admises par la limite de débit. */
  guestBudget = Number.POSITIVE_INFINITY

  addUser(user: Partial<SignInAccount> & { id: string }): SignInAccount {
    const record: SignInAccount = {
      email: `${user.id}@example.test`,
      displayName: 'Test',
      status: 'active',
      isInstanceAdmin: false,
      kind: 'person',
      ...user,
    }
    this.users.set(record.id, record)

    return record
  }

  addGrant(userId: string, grant: GrantRow): void {
    this.grants.set(userId, [...(this.grants.get(userId) ?? []), grant])
  }

  /** Ouvre une session pour le compte et renvoie son identifiant. */
  addSession(
    userId: string,
    id: string = 'a'.repeat(43),
    options: Pick<Session, 'guest' | 'method'> = { method: 'local' },
  ): string {
    const now = Date.now()
    this.sessions.set(id, {
      id,
      userId,
      createdAt: now,
      lastSeenAt: now,
      ip: null,
      userAgent: null,
      ...options,
    })

    return id
  }

  asSessionService(): SessionService {
    return {
      read: (id: string): Promise<Session | null> =>
        this.failSessions
          ? Promise.reject(new Error('Valkey indisponible'))
          : Promise.resolve(this.sessions.get(id) ?? null),
      touch: (): Promise<void> => Promise.resolve(),
      destroy: (id: string): Promise<void> => {
        this.sessions.delete(id)
        return Promise.resolve()
      },
    } as unknown as SessionService
  }

  /** Le vrai évaluateur, branché sur les comptes et accords en mémoire et sur un cache sans Valkey. */
  asAuthzService(): AuthzService {
    const repo = {
      userStatus: (id: string): Promise<SignInAccount['status'] | null> =>
        Promise.resolve(this.users.get(id)?.status ?? null),
      grantsOf: (id: string): Promise<GrantRow[]> =>
        this.failGrants
          ? Promise.reject(new Error('Base indisponible'))
          : Promise.resolve(this.grants.get(id) ?? []),
    } as unknown as AuthzRepo
    const stored = new Map<string, Snapshot>()
    const cache = {
      read: (id: string): Promise<{ version: string; snapshot: Snapshot | null }> =>
        Promise.resolve({ version: '1', snapshot: stored.get(id) ?? null }),
      write: (id: string, _version: string, snapshot: Snapshot): Promise<void> => {
        stored.set(id, snapshot)
        return Promise.resolve()
      },
      bump: (): Promise<void> => Promise.resolve(),
      forget: (): Promise<void> => Promise.resolve(),
    } as unknown as SnapshotCache

    return new AuthzService(repo, cache, {} as unknown as SpaceAccessRepo)
  }

  asUserService(): UserService {
    return {
      findById: (id: string): Promise<SignInAccount | null> => {
        const user = this.users.get(id)

        return Promise.resolve(user?.kind === 'person' ? user : null)
      },
      findSignInById: (id: string): Promise<SignInAccount | null> =>
        Promise.resolve(this.users.get(id) ?? null),
    } as unknown as UserService
  }

  asGuestSwitch(): GuestSwitchService {
    return { enabled: () => Promise.resolve(this.guestsEnabled) } as unknown as GuestSwitchService
  }

  asRateLimits(): RateLimitService {
    return {
      allow: (): Promise<boolean> => {
        this.guestBudget -= 1

        return Promise.resolve(this.guestBudget >= 0)
      },
    } as unknown as RateLimitService
  }
}

/** Module global qui fournit la configuration et les doublures à la place des vrais modules. */
export const doublesModule = (doubles: SecurityDoubles): Type => {
  @Global()
  @Module({
    providers: [
      { provide: APP_CONFIG, useValue: TEST_CONFIG },
      { provide: SessionService, useValue: doubles.asSessionService() },
      { provide: UserService, useValue: doubles.asUserService() },
      { provide: AuthzService, useValue: doubles.asAuthzService() },
      { provide: GuestSwitchService, useValue: doubles.asGuestSwitch() },
      { provide: RateLimitService, useValue: doubles.asRateLimits() },
      // L'API publique n'est pas exercée ici : un jeton y est toujours refusé et aucune référence de projet n'existe.
      {
        provide: ApiTokenAuthenticator,
        useValue: { authenticate: () => Promise.reject(new UnauthorizedException()) },
      },
      {
        provide: McpBearerAuthenticator,
        useValue: { authenticate: () => Promise.reject(new UnauthorizedException()) },
      },
      {
        provide: ProjectRefService,
        useValue: { projectOf: () => null, projectOfTicket: () => null },
      },
    ],
    exports: [
      APP_CONFIG,
      SessionService,
      UserService,
      AuthzService,
      GuestSwitchService,
      RateLimitService,
      ApiTokenAuthenticator,
      McpBearerAuthenticator,
      ProjectRefService,
    ],
  })
  class DoublesModule {}

  return DoublesModule
}
