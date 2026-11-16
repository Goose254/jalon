import { Global, Module } from '@nestjs/common'
import type { Type } from '@nestjs/common'

import { TEST_APP_ORIGIN, TEST_ENCRYPTION_KEY } from './test-env.js'
import { APP_CONFIG } from '../../src/config/config.module.js'
import type { Env } from '../../src/config/env.js'
import { UserService } from '../../src/identity/user.service.js'
import type { UserRecord } from '../../src/identity/user.types.js'
import { SessionService } from '../../src/session/session.service.js'
import type { Session } from '../../src/session/session.types.js'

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
}

/** Sessions et comptes en mémoire, pour exercer les gardes sans Valkey ni base. */
export class SecurityDoubles {
  readonly users = new Map<string, UserRecord>()
  readonly sessions = new Map<string, Session>()
  /** Fait échouer toute lecture de session, comme une panne de Valkey. */
  failSessions = false

  addUser(user: Partial<UserRecord> & { id: string }): UserRecord {
    const record: UserRecord = {
      email: `${user.id}@example.test`,
      displayName: 'Test',
      status: 'active',
      isInstanceAdmin: false,
      ...user,
    }
    this.users.set(record.id, record)

    return record
  }

  /** Ouvre une session pour le compte et renvoie son identifiant. */
  addSession(userId: string, id: string = 'a'.repeat(43)): string {
    const now = Date.now()
    this.sessions.set(id, {
      id,
      userId,
      createdAt: now,
      lastSeenAt: now,
      ip: null,
      userAgent: null,
      method: 'local',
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

  asUserService(): UserService {
    return {
      findById: (id: string): Promise<UserRecord | null> =>
        Promise.resolve(this.users.get(id) ?? null),
    } as unknown as UserService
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
    ],
    exports: [APP_CONFIG, SessionService, UserService],
  })
  class DoublesModule {}

  return DoublesModule
}
